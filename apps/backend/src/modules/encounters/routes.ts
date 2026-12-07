import { Router, type Request, type Response } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { id, parse } from "../registry/validation.js";
import { audit, sessionService, type Actor } from "../security/session.js";
import { clinicalPage, diagnosisInput, emptyInput, medicationInput, notesInput, orderChange } from "./validation.js";
import { canChangeMedication, canCloseEncounter, canStartEncounter, doctorCanAccess } from "./workflow.js";

const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
const conflict = (message: string) => new ApiError(409, "CONFLICT", message);
const encounterFields = { id: true, appointmentId: true, status: true, openedAt: true, closedAt: true, notes: true, version: true } as const;
const appointmentFields = { id: true, patientId: true, providerId: true, status: true } as const;
const diagnosisFields = { id: true, encounterId: true, code: true, description: true, createdAt: true } as const;
const medicationFields = { id: true, encounterId: true, medication: true, dose: true, route: true, frequency: true, status: true, createdAt: true } as const;

// Lock in the same order as appointment and consent services. Re-read after acquiring locks.
async function authorizedAppointment(tx: Prisma.TransactionClient, actor: Actor, appointmentId: string) {
  const scope = actor.role === "PATIENT" ? { patient: { userId: actor.id } } : { provider: { userId: actor.id } };
  const initial = await tx.appointment.findFirst({ where: { id: appointmentId, ...scope }, select: appointmentFields });
  if (!initial) throw hidden();
  await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${initial.patientId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Staff" WHERE id = ${initial.providerId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${appointmentId}::uuid FOR UPDATE`;
  const row = await tx.appointment.findFirst({ where: { id: appointmentId, ...scope }, select: appointmentFields });
  if (!row || row.patientId !== initial.patientId || row.providerId !== initial.providerId) throw hidden();
  if (actor.role === "DOCTOR") {
    const consent = await tx.consent.findUnique({ where: { patientId_providerId_scope: { patientId: row.patientId, providerId: row.providerId, scope: "CARE" } } });
    const assigned = await tx.staff.findFirst({ where: { id: row.providerId, userId: actor.id, user: { role: "DOCTOR", active: true } }, select: { id: true } });
    if (!doctorCanAccess(!!assigned, consent?.status === "GRANTED", ["CHECKED_IN", "IN_PROGRESS"].includes(row.status))) throw hidden();
  }
  return row;
}
export async function authorizedEncounter(tx: Prisma.TransactionClient, actor: Actor, encounterId: string) {
  const scope = actor.role === "PATIENT" ? { appointment: { patient: { userId: actor.id } } } : { appointment: { provider: { userId: actor.id } } };
  const initial = await tx.encounter.findFirst({ where: { id: encounterId, ...scope }, select: { appointmentId: true } });
  if (!initial) throw hidden();
  const appointment = await authorizedAppointment(tx, actor, initial.appointmentId);
  await tx.$queryRaw`SELECT id FROM "Encounter" WHERE id = ${encounterId}::uuid FOR UPDATE`;
  const encounter = await tx.encounter.findFirst({ where: { id: encounterId, appointmentId: appointment.id }, select: encounterFields });
  if (!encounter) throw hidden();
  return { encounter, appointment };
}
export function requireOpen(context: Awaited<ReturnType<typeof authorizedEncounter>>) {
  if (!canCloseEncounter(context.appointment.status, context.encounter.status)) throw conflict("Encounter is not open for clinical changes");
}
function paged<T>(items: T[], q: { page: number; limit: number }) {
  return { items: items.slice(0, q.limit), page: q.page, limit: q.limit, hasMore: items.length > q.limit };
}
export function encounterRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const router = Router();
  const sessions = sessionService(db, config.JWT_SECRET);
  async function actorFor(req: Request, res: Response, action: string, write = false) {
    const actor = await sessions.authenticate(req.get("Authorization"));
    res.setHeader("Cache-Control", "no-store");
    if (actor.role !== "DOCTOR" && (write || actor.role !== "PATIENT")) {
      await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, "Encounter");
      throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    }
    return actor;
  }
  async function operation<T>(actor: Actor, res: Response, action: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try { return await db.$transaction(fn); }
    catch (err) {
      const mapped = err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2004", "P2034"].includes(err.code) ? conflict("Clinical record conflicts with existing data") : err;
      // A denied write must survive the rollback, without clinical content in its audit record.
      if (mapped instanceof ApiError && [403, 404, 409].includes(mapped.status)) await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, "Encounter");
      throw mapped;
    }
  }
  router.post("/appointments/:id/encounter", async (req, res) => {
    const action = "START_ENCOUNTER", actor = await actorFor(req, res, action, true);
    const appointmentId = parse(id, req.params.id);
    parse(emptyInput, req.body ?? {});
    const result = await operation(actor, res, action, async tx => {
      const appointment = await authorizedAppointment(tx, actor, appointmentId);
      const existing = await tx.encounter.findUnique({ where: { appointmentId }, select: encounterFields });
      if (existing && existing.status === "OPEN" && appointment.status === "IN_PROGRESS") {
        await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, appointment.patientId, "Encounter", existing.id);
        return { encounter: existing, replay: true };
      }
      if (existing || !canStartEncounter(appointment.status)) throw conflict("Appointment must be checked in before starting an encounter");
      const encounter = await tx.encounter.create({ data: { appointmentId }, select: encounterFields });
      await tx.appointment.update({ where: { id: appointmentId }, data: { status: "IN_PROGRESS" } });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, appointment.patientId, "Encounter", encounter.id);
      return { encounter, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/encounters/:id", async (req, res) => {
    const action = "READ_ENCOUNTER", actor = await actorFor(req, res, action);
    const encounterId = parse(id, req.params.id);
    const result = await operation(actor, res, action, async tx => {
      const { encounter, appointment } = await authorizedEncounter(tx, actor, encounterId);
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, appointment.patientId, "Encounter", encounterId);
      return { encounter, appointment };
    });
    res.json(result);
  });
  router.patch("/encounters/:id/notes", async (req, res) => {
    const action = "UPDATE_ENCOUNTER_NOTES", actor = await actorFor(req, res, action, true);
    const encounterId = parse(id, req.params.id), input = parse(notesInput, req.body);
    const encounter = await operation(actor, res, action, async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      requireOpen(context);
      if (context.encounter.version !== input.expectedVersion) throw conflict("Encounter notes have changed; reload before editing");
      const updated = await tx.encounter.update({ where: { id: encounterId }, data: { notes: input.notes, version: { increment: 1 } }, select: encounterFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "Encounter", encounterId);
      return updated;
    });
    res.json({ encounter });
  });
  router.post("/encounters/:id/diagnoses", async (req, res) => {
    const action = "CREATE_DIAGNOSIS", actor = await actorFor(req, res, action, true);
    const encounterId = parse(id, req.params.id), input = parse(diagnosisInput, req.body);
    const result = await operation(actor, res, action, async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      requireOpen(context);
      const existing = await tx.diagnosis.findUnique({ where: { id: input.diagnosisId }, select: diagnosisFields });
      if (existing && (existing.encounterId !== encounterId || existing.code !== input.code || existing.description !== input.description)) throw conflict("Diagnosis request identifier is already in use");
      const diagnosis = existing ?? await tx.diagnosis.create({ data: { id: input.diagnosisId, encounterId, code: input.code, description: input.description }, select: diagnosisFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "Diagnosis", diagnosis.id);
      return { diagnosis, replay: !!existing };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/encounters/:id/diagnoses", async (req, res) => {
    const action = "LIST_DIAGNOSES", actor = await actorFor(req, res, action);
    const encounterId = parse(id, req.params.id), q = parse(clinicalPage, req.query);
    const result = await operation(actor, res, action, async tx => {
      const { appointment } = await authorizedEncounter(tx, actor, encounterId);
      const items = await tx.diagnosis.findMany({ where: { encounterId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (q.page - 1) * q.limit, take: q.limit + 1, select: diagnosisFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, appointment.patientId, "Encounter", encounterId);
      return paged(items, q);
    });
    res.json(result);
  });
  router.post("/encounters/:id/medications", async (req, res) => {
    const action = "CREATE_MEDICATION_ORDER", actor = await actorFor(req, res, action, true);
    const encounterId = parse(id, req.params.id), input = parse(medicationInput, req.body);
    const result = await operation(actor, res, action, async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      requireOpen(context);
      const { orderId, ...fields } = input;
      const existing = await tx.medicationOrder.findUnique({ where: { id: orderId }, select: medicationFields });
      if (existing && (existing.encounterId !== encounterId || existing.medication !== fields.medication || existing.dose !== fields.dose || existing.route !== fields.route || existing.frequency !== fields.frequency)) throw conflict("Medication request identifier is already in use");
      const order = existing ?? await tx.medicationOrder.create({ data: { id: orderId, encounterId, ...fields }, select: medicationFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "MedicationOrder", order.id);
      return { order, replay: !!existing };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/encounters/:id/medications", async (req, res) => {
    const action = "LIST_MEDICATION_ORDERS", actor = await actorFor(req, res, action);
    const encounterId = parse(id, req.params.id), q = parse(clinicalPage, req.query);
    const result = await operation(actor, res, action, async tx => {
      const { appointment } = await authorizedEncounter(tx, actor, encounterId);
      const items = await tx.medicationOrder.findMany({ where: { encounterId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (q.page - 1) * q.limit, take: q.limit + 1, select: medicationFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, appointment.patientId, "Encounter", encounterId);
      return paged(items, q);
    });
    res.json(result);
  });
  router.patch("/encounters/:id/medications/:orderId/status", async (req, res) => {
    const action = "CHANGE_MEDICATION_STATUS", actor = await actorFor(req, res, action, true);
    const encounterId = parse(id, req.params.id), orderId = parse(id, req.params.orderId), input = parse(orderChange, req.body);
    const order = await operation(actor, res, action, async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      requireOpen(context);
      const existing = await tx.medicationOrder.findFirst({ where: { id: orderId, encounterId }, select: medicationFields });
      if (!existing) throw hidden();
      if (!canChangeMedication(input.expectedStatus, input.status)) throw conflict("Invalid medication status transition");
      if (existing.status === input.status) {
        await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "MedicationOrder", orderId);
        return existing;
      }
      if (existing.status !== input.expectedStatus) throw conflict("Medication status changed; reload before editing");
      const updated = await tx.medicationOrder.update({ where: { id: orderId }, data: { status: input.status }, select: medicationFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "MedicationOrder", orderId);
      return updated;
    });
    res.json({ order });
  });
  router.post("/encounters/:id/close", async (req, res) => {
    const action = "CLOSE_ENCOUNTER", actor = await actorFor(req, res, action, true);
    const encounterId = parse(id, req.params.id);
    parse(emptyInput, req.body ?? {});
    const encounter = await operation(actor, res, action, async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      requireOpen(context);
      const closed = await tx.encounter.update({ where: { id: encounterId }, data: { status: "CLOSED", closedAt: new Date() }, select: encounterFields });
      await tx.appointment.update({ where: { id: context.appointment.id }, data: { status: "COMPLETED" } });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "Encounter", encounterId);
      return closed;
    });
    res.json({ encounter });
  });
  return router;
}
