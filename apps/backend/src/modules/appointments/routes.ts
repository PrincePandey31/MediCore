import { createHash } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { Prisma, type PrismaClient, type Role } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { audit, sessionService, type Actor } from "../security/session.js";
import { id, parse } from "../registry/validation.js";
import { bookingInput, rescheduleInput, statusInput, waitInput, listInput, appointmentQuery, transitionAllowed } from "./validation.js";

const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
const conflict = (message = "Appointment or waiting-list entry conflicts with existing data") => new ApiError(409, "CONFLICT", message);
const forbidden = () => new ApiError(403, "FORBIDDEN", "Access is not permitted");
const appointmentFields = { id: true, patientId: true, providerId: true, startsAt: true, endsAt: true, status: true } as const;
const waitFields = { id: true, patientId: true, providerId: true, requestedAt: true, fulfilledAt: true } as const;
const activeStatuses: Prisma.AppointmentWhereInput["status"] = { notIn: ["CANCELLED", "NO_SHOW"] };
const readers: Role[] = ["PATIENT", "RECEPTIONIST", "DOCTOR"];
const writers: Role[] = ["PATIENT", "RECEPTIONIST"];
const sameTime = (a: Date, b: Date) => a.getTime() === b.getTime();
const sameSlot = (a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }) => sameTime(a.startsAt, b.startsAt) && sameTime(a.endsAt, b.endsAt);
function scope(actor: Actor) {
  if (actor.role === "PATIENT") return { patient: { userId: actor.id } };
  if (actor.role === "DOCTOR") return { provider: { userId: actor.id } };
  return {};
}
function paging(q: { page: number; limit: number }) { return { skip: (q.page - 1) * q.limit, take: q.limit + 1 }; }
function page<T>(items: T[], q: { page: number; limit: number }) { return { items: items.slice(0, q.limit), page: q.page, limit: q.limit, hasMore: items.length > q.limit }; }

// Use the same patient lock as consent operations, then the provider lock used by schedule writers.
async function lockParticipants(tx: Prisma.TransactionClient, actor: Actor, patientId: string, providerId: string) {
  const patient = await tx.patient.findFirst({ where: { id: patientId, ...(actor.role === "PATIENT" ? { userId: actor.id } : {}) }, select: { id: true } });
  if (!patient) throw hidden();
  await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${patientId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Staff" WHERE id = ${providerId}::uuid FOR UPDATE`;
  if (!await tx.patient.findFirst({ where: { id: patientId, ...(actor.role === "PATIENT" ? { userId: actor.id } : {}) }, select: { id: true } })) throw hidden();
}
async function activeProvider(tx: Prisma.TransactionClient, providerId: string) {
  if (!await tx.staff.findFirst({ where: { id: providerId, user: { role: "DOCTOR", active: true } }, select: { id: true } })) throw hidden();
}
async function checkSlot(tx: Prisma.TransactionClient, patientId: string, providerId: string, slot: { startsAt: Date; endsAt: Date }, excludeId?: string) {
  if (slot.startsAt <= new Date()) throw new ApiError(400, "INVALID_INPUT", "Appointment must start in the future");
  await activeProvider(tx, providerId);
  if (!await tx.providerSchedule.findFirst({ where: { providerId, startsAt: { lte: slot.startsAt }, endsAt: { gte: slot.endsAt } }, select: { id: true } })) throw conflict("Requested time is outside provider availability");
  if (await tx.appointment.findFirst({ where: { id: excludeId ? { not: excludeId } : undefined, OR: [{ providerId }, { patientId }], status: activeStatuses, startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt } }, select: { id: true } })) throw conflict("Requested time is unavailable");
}

export function appointmentRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const sessions = sessionService(db, config.JWT_SECRET);
  const router = Router();
  async function actorFor(req: Request, res: Response, roles: Role[], action: string) {
    const actor = await sessions.authenticate(req.get("Authorization"));
    res.setHeader("Cache-Control", "no-store");
    if (!roles.includes(actor.role)) {
      await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, "AppointmentWorkflow");
      throw forbidden();
    }
    return actor;
  }
  async function operation<T>(actor: Actor, res: Response, action: string, fn: () => Promise<T>): Promise<T> {
    try { return await fn(); }
    catch (err) {
      const mapped = err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2004", "P2034"].includes(err.code) ? conflict() : err;
      if (mapped instanceof ApiError && [403, 404, 409].includes(mapped.status)) await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, "AppointmentWorkflow");
      throw mapped;
    }
  }
  router.post("/appointments", async (req, res) => {
    const actor = await actorFor(req, res, writers, "BOOK_APPOINTMENT");
    const input = parse(bookingInput, req.body);
    const fingerprint = createHash("sha256").update(JSON.stringify([input.patientId, input.providerId, input.startsAt.toISOString(), input.endsAt.toISOString(), input.waitingListId ?? null])).digest("hex");
    const result = await operation(actor, res, "BOOK_APPOINTMENT", () => db.$transaction(async tx => {
      await lockParticipants(tx, actor, input.patientId, input.providerId);
      const existing = await tx.appointment.findUnique({ where: { id: input.bookingId }, select: { ...appointmentFields, bookingFingerprint: true } });
      if (existing) {
        if (existing.patientId !== input.patientId || existing.providerId !== input.providerId || existing.bookingFingerprint !== fingerprint) throw conflict();
        const { bookingFingerprint: _fingerprint, ...appointment } = existing;
        await audit(tx, res.locals.requestId, "REPLAY_BOOKING", "ALLOWED", actor.id, input.patientId, "Appointment", existing.id);
        return { appointment, replay: true };
      }
      await checkSlot(tx, input.patientId, input.providerId, input);
      if (input.waitingListId) {
        const fulfilled = await tx.waitingListEntry.updateMany({ where: { id: input.waitingListId, patientId: input.patientId, providerId: input.providerId, fulfilledAt: null }, data: { fulfilledAt: new Date() } });
        if (!fulfilled.count) throw conflict("Waiting-list entry is not available");
        await audit(tx, res.locals.requestId, "FULFILL_WAITING_LIST", "ALLOWED", actor.id, input.patientId, "WaitingListEntry", input.waitingListId);
      }
      const appointment = await tx.appointment.create({ data: { id: input.bookingId, bookingFingerprint: fingerprint, patientId: input.patientId, providerId: input.providerId, startsAt: input.startsAt, endsAt: input.endsAt }, select: appointmentFields });
      await audit(tx, res.locals.requestId, "BOOK_APPOINTMENT", "ALLOWED", actor.id, input.patientId, "Appointment", appointment.id);
      return { appointment, replay: false };
    }));
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/appointments", async (req, res) => {
    const actor = await actorFor(req, res, readers, "LIST_APPOINTMENTS");
    const q = parse(appointmentQuery, req.query);
    const rows = await db.$transaction(async tx => {
      const result = await tx.appointment.findMany({ where: { ...scope(actor), providerId: q.providerId, patientId: q.patientId, status: q.status }, select: appointmentFields, orderBy: [{ startsAt: "asc" }, { id: "asc" }], ...paging(q) });
      await audit(tx, res.locals.requestId, "LIST_APPOINTMENTS", "ALLOWED", actor.id, undefined, "Appointment");
      return result;
    });
    res.json(page(rows, q));
  });
  router.get("/appointments/:id", async (req, res) => {
    const actor = await actorFor(req, res, readers, "READ_APPOINTMENT");
    const appointmentId = parse(id, req.params.id);
    const appointment = await operation(actor, res, "READ_APPOINTMENT", () => db.$transaction(async tx => {
      const row = await tx.appointment.findFirst({ where: { id: appointmentId, ...scope(actor) }, select: appointmentFields });
      if (!row) throw hidden();
      await audit(tx, res.locals.requestId, "READ_APPOINTMENT", "ALLOWED", actor.id, row.patientId, "Appointment", row.id);
      return row;
    }));
    res.json({ appointment });
  });
  async function lockedAppointment(tx: Prisma.TransactionClient, actor: Actor, appointmentId: string) {
    const row = await tx.appointment.findFirst({ where: { id: appointmentId, ...scope(actor) }, select: appointmentFields });
    if (!row) throw hidden();
    await lockParticipants(tx, actor, row.patientId, row.providerId);
    await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${appointmentId}::uuid FOR UPDATE`;
    const current = await tx.appointment.findFirst({ where: { id: appointmentId, ...scope(actor) }, select: appointmentFields });
    if (!current) throw hidden();
    return current;
  }
  router.patch("/appointments/:id/reschedule", async (req, res) => {
    const actor = await actorFor(req, res, writers, "RESCHEDULE_APPOINTMENT");
    const appointmentId = parse(id, req.params.id), input = parse(rescheduleInput, req.body);
    const appointment = await operation(actor, res, "RESCHEDULE_APPOINTMENT", () => db.$transaction(async tx => {
      const row = await lockedAppointment(tx, actor, appointmentId);
      if (row.status !== "BOOKED" || row.startsAt <= new Date()) throw conflict("Only future booked appointments can be rescheduled");
      if (sameSlot(row, input)) { await audit(tx, res.locals.requestId, "REPLAY_RESCHEDULE", "ALLOWED", actor.id, row.patientId, "Appointment", row.id); return row; }
      if (!sameTime(row.startsAt, input.expectedStartsAt) || !sameTime(row.endsAt, input.expectedEndsAt)) throw conflict("Appointment has changed; reload before rescheduling");
      await checkSlot(tx, row.patientId, row.providerId, input, row.id);
      const result = await tx.appointment.update({ where: { id: row.id }, data: { startsAt: input.startsAt, endsAt: input.endsAt }, select: appointmentFields });
      await audit(tx, res.locals.requestId, "RESCHEDULE_APPOINTMENT", "ALLOWED", actor.id, row.patientId, "Appointment", row.id);
      return result;
    }));
    res.json({ appointment });
  });
  router.patch("/appointments/:id/status", async (req, res) => {
    const actor = await actorFor(req, res, writers, "CHANGE_APPOINTMENT_STATUS");
    const appointmentId = parse(id, req.params.id), input = parse(statusInput, req.body);
    if (actor.role === "PATIENT" && input.status !== "CANCELLED") { await audit(db, res.locals.requestId, "CHANGE_APPOINTMENT_STATUS", "DENIED", actor.id, undefined, "Appointment"); throw forbidden(); }
    const appointment = await operation(actor, res, "CHANGE_APPOINTMENT_STATUS", () => db.$transaction(async tx => {
      const row = await lockedAppointment(tx, actor, appointmentId);
      if (row.status === input.status) { await audit(tx, res.locals.requestId, "REPLAY_STATUS", "ALLOWED", actor.id, row.patientId, "Appointment", row.id); return row; }
      if (!transitionAllowed(row.status, input.status, actor.role)) throw conflict("Invalid appointment transition");
      const now = Date.now();
      if (input.status === "CHECKED_IN" && (now < row.startsAt.getTime() - 30 * 60000 || now >= row.endsAt.getTime())) throw conflict("Check-in is allowed from 30 minutes before the appointment until its end");
      if (input.status === "NO_SHOW" && now < row.endsAt.getTime()) throw conflict("No-show can only be recorded after the appointment ends");
      if (input.status === "CANCELLED" && now >= row.startsAt.getTime()) throw conflict("Cancellation is allowed before the appointment starts");
      const result = await tx.appointment.update({ where: { id: row.id }, data: { status: input.status }, select: appointmentFields });
      await audit(tx, res.locals.requestId, `APPOINTMENT_${input.status}`, "ALLOWED", actor.id, row.patientId, "Appointment", row.id);
      return result;
    }));
    res.json({ appointment });
  });
  router.post("/waiting-list", async (req, res) => {
    const actor = await actorFor(req, res, writers, "JOIN_WAITING_LIST");
    const input = parse(waitInput, req.body);
    const result = await operation(actor, res, "JOIN_WAITING_LIST", () => db.$transaction(async tx => {
      await lockParticipants(tx, actor, input.patientId, input.providerId);
      const existing = await tx.waitingListEntry.findUnique({ where: { id: input.entryId }, select: waitFields });
      if (existing) {
        if (existing.patientId !== input.patientId || existing.providerId !== input.providerId) throw conflict();
        await audit(tx, res.locals.requestId, "REPLAY_WAITING_LIST", "ALLOWED", actor.id, input.patientId, "WaitingListEntry", existing.id);
        return { entry: existing, replay: true };
      }
      await activeProvider(tx, input.providerId);
      if (await tx.waitingListEntry.findFirst({ where: { patientId: input.patientId, providerId: input.providerId, fulfilledAt: null }, select: { id: true } })) throw conflict("An active waiting-list entry already exists");
      const entry = await tx.waitingListEntry.create({ data: { id: input.entryId, patientId: input.patientId, providerId: input.providerId }, select: waitFields });
      await audit(tx, res.locals.requestId, "JOIN_WAITING_LIST", "ALLOWED", actor.id, input.patientId, "WaitingListEntry", entry.id);
      return { entry, replay: false };
    }));
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/waiting-list", async (req, res) => {
    const actor = await actorFor(req, res, readers, "LIST_WAITING_LIST");
    const q = parse(listInput, req.query);
    const rows = await db.$transaction(async tx => {
      const items = await tx.waitingListEntry.findMany({ where: { ...scope(actor), patientId: q.patientId, providerId: q.providerId, fulfilledAt: null }, select: waitFields, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], ...paging(q) });
      await audit(tx, res.locals.requestId, "LIST_WAITING_LIST", "ALLOWED", actor.id, undefined, "WaitingListEntry");
      return items;
    });
    res.json(page(rows, q));
  });
  return router;
}
