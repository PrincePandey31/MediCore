import { Router, type Request, type Response } from "express";
import { Prisma, type PrismaClient, type Role } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { id, parse } from "../registry/validation.js";
import { audit, sessionService, type Actor } from "../security/session.js";
import { authorizedEncounter, requireOpen } from "../encounters/routes.js";
import { emptyInput } from "../encounters/validation.js";
import { labInput, resultInput, page, invoiceInput, invoiceQuery, invoiceChange, canChangeInvoice } from "./validation.js";

const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
const conflict = (message: string) => new ApiError(409, "CONFLICT", message);
const orderFields = { id: true, encounterId: true, testCode: true, status: true, createdAt: true, assignedLabStaffId: true } as const;
const resultFields = { id: true, labOrderId: true, value: true, unit: true, referenceLow: true, referenceHigh: true, recordedAt: true } as const;
const invoiceFields = { id: true, patientId: true, invoiceNumber: true, amountMinor: true, currency: true, status: true, createdAt: true } as const;
function paged<T>(items: T[], q: { page: number; limit: number }) {
  return { items: items.slice(0, q.limit), page: q.page, limit: q.limit, hasMore: items.length > q.limit };
}
async function technician(tx: Prisma.TransactionClient, actor: Actor) {
  const staff = await tx.staff.findFirst({ where: { userId: actor.id, user: { role: "LAB_TECHNICIAN", active: true } }, select: { id: true } });
  if (!staff) throw hidden();
  return staff.id;
}
// Follow the same lock order as encounters and consent updates. A lab order is
// associated with a patient only through its encounter; never accept a patient ID in result input.
async function labContext(tx: Prisma.TransactionClient, encounterId: string, orderId: string) {
  const initial = await tx.labOrder.findFirst({ where: { id: orderId, encounterId }, select: { encounter: { select: { appointment: { select: { id: true, patientId: true, providerId: true } } } } } });
  if (!initial) throw hidden();
  const appt = initial.encounter.appointment;
  await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${appt.patientId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Staff" WHERE id = ${appt.providerId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${appt.id}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Encounter" WHERE id = ${encounterId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "LabOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
  const order = await tx.labOrder.findFirst({ where: { id: orderId, encounterId, encounter: { appointment: { id: appt.id, patientId: appt.patientId, providerId: appt.providerId } } }, select: orderFields });
  const consent = await tx.consent.findUnique({ where: { patientId_providerId_scope: { patientId: appt.patientId, providerId: appt.providerId, scope: "CARE" } } });
  if (!order || consent?.status !== "GRANTED") throw hidden();
  return { order, patientId: appt.patientId };
}
export function labBillingRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const router = Router();
  const sessions = sessionService(db, config.JWT_SECRET);
  async function actorFor(req: Request, res: Response, action: string, roles: Role[], resource: string) {
    const actor = await sessions.authenticate(req.get("Authorization"));
    res.setHeader("Cache-Control", "no-store");
    if (!roles.includes(actor.role)) {
      await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, resource);
      throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    }
    return actor;
  }
  async function operation<T>(actor: Actor, res: Response, action: string, resource: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    try { return await db.$transaction(fn); }
    catch (err) {
      const mapped = err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2004", "P2034"].includes(err.code) ? conflict("Record conflicts with existing data") : err;
      if (mapped instanceof ApiError && [403, 404, 409].includes(mapped.status)) await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, resource);
      throw mapped;
    }
  }
  router.post("/encounters/:id/lab-orders", async (req, res) => {
    const action = "CREATE_LAB_ORDER", actor = await actorFor(req, res, action, ["DOCTOR"], "LabOrder");
    const encounterId = parse(id, req.params.id), input = parse(labInput, req.body);
    const result = await operation(actor, res, action, "LabOrder", async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId); requireOpen(context);
      const existing = await tx.labOrder.findUnique({ where: { id: input.orderId }, select: orderFields });
      if (existing && (existing.encounterId !== encounterId || existing.testCode !== input.testCode)) throw conflict("Order identifier is already in use");
      const order = existing ?? await tx.labOrder.create({ data: { id: input.orderId, encounterId, testCode: input.testCode }, select: orderFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "LabOrder", order.id);
      return { order, replay: !!existing };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/encounters/:id/lab-orders", async (req, res) => {
    const action = "LIST_LAB_ORDERS", actor = await actorFor(req, res, action, ["PATIENT", "DOCTOR"], "LabOrder");
    const encounterId = parse(id, req.params.id), q = parse(page, req.query);
    const result = await operation(actor, res, action, "LabOrder", async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId);
      const items = await tx.labOrder.findMany({ where: { encounterId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (q.page - 1) * q.limit, take: q.limit + 1,
        select: { id: true, encounterId: true, testCode: true, status: true, createdAt: true, labResult: { select: resultFields } } });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "Encounter", encounterId);
      return paged(items.map(row => ({ ...row, labResult: row.status === "COMPLETED" ? row.labResult : null })), q);
    });
    res.json(result);
  });
  router.get("/lab/queue", async (req, res) => {
    const action = "LIST_LAB_QUEUE", actor = await actorFor(req, res, action, ["LAB_TECHNICIAN"], "LabOrder"), q = parse(page, req.query);
    const result = await operation(actor, res, action, "LabOrder", async tx => {
      const staffId = await technician(tx, actor);
      // Restrict even queue metadata to currently consented orders. The join checks
      // the consent for the actual ordering provider, not a client-supplied ID.
      const items = await tx.$queryRaw<Prisma.LabOrderGetPayload<{ select: typeof orderFields }>[]>`
        SELECT l.id, l."encounterId", l."testCode", l.status, l."createdAt", l."assignedLabStaffId"
        FROM "LabOrder" l JOIN "Encounter" e ON e.id = l."encounterId"
        JOIN "Appointment" a ON a.id = e."appointmentId"
        JOIN "Consent" c ON c."patientId" = a."patientId" AND c."providerId" = a."providerId"
          AND c.scope = 'CARE' AND c.status = 'GRANTED'
        WHERE l."testCode" IN ('DEMO-A', 'DEMO-B') AND ((l.status = 'ORDERED' AND l."assignedLabStaffId" IS NULL)
          OR (l.status = 'IN_PROGRESS' AND l."assignedLabStaffId" = ${staffId}::uuid))
        ORDER BY l."createdAt", l.id LIMIT ${q.limit + 1} OFFSET ${(q.page - 1) * q.limit}`;
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, undefined, "LabOrder");
      return paged(items, q);
    });
    res.json(result);
  });
  router.post("/encounters/:id/lab-orders/:orderId/claim", async (req, res) => {
    const action = "CLAIM_LAB_ORDER", actor = await actorFor(req, res, action, ["LAB_TECHNICIAN"], "LabOrder");
    const encounterId = parse(id, req.params.id), orderId = parse(id, req.params.orderId); parse(emptyInput, req.body ?? {});
    const order = await operation(actor, res, action, "LabOrder", async tx => {
      const staffId = await technician(tx, actor), context = await labContext(tx, encounterId, orderId);
      if (context.order.assignedLabStaffId && context.order.assignedLabStaffId !== staffId) throw hidden();
      if (context.order.status !== "ORDERED" && context.order.status !== "IN_PROGRESS") throw conflict("Order cannot be claimed");
      if (context.order.status === "IN_PROGRESS" && context.order.assignedLabStaffId !== staffId) throw conflict("Order is not available for claiming");
      const updated = await tx.labOrder.update({ where: { id: orderId }, data: { assignedLabStaffId: staffId, status: "IN_PROGRESS" }, select: orderFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.patientId, "LabOrder", orderId);
      return updated;
    });
    res.json({ order });
  });
  router.post("/encounters/:id/lab-orders/:orderId/result", async (req, res) => {
    const action = "SUBMIT_LAB_RESULT", actor = await actorFor(req, res, action, ["LAB_TECHNICIAN"], "LabResult");
    const encounterId = parse(id, req.params.id), orderId = parse(id, req.params.orderId), input = parse(resultInput, req.body);
    const result = await operation(actor, res, action, "LabResult", async tx => {
      const staffId = await technician(tx, actor), context = await labContext(tx, encounterId, orderId);
      if (context.order.assignedLabStaffId !== staffId) throw hidden();
      if (context.order.testCode !== input.testCode) throw conflict("Test code does not match the order");
      const existing = await tx.labResult.findUnique({ where: { labOrderId: orderId }, select: resultFields });
      const same = (a: Prisma.Decimal | null, b: string | undefined) => a === null ? b === undefined : b !== undefined && a.equals(b);
      if (existing && (existing.id !== input.resultId || !same(existing.value, input.value) || existing.unit !== input.unit || !same(existing.referenceLow, input.referenceLow) || !same(existing.referenceHigh, input.referenceHigh))) throw conflict("A different result already exists");
      if (!existing && context.order.status !== "IN_PROGRESS") throw conflict("Order is not in progress");
      if (existing && context.order.status !== "COMPLETED") throw conflict("Order status is inconsistent");
      const labResult = existing ?? await tx.labResult.create({ data: { id: input.resultId, labOrderId: orderId, value: input.value, unit: input.unit, referenceLow: input.referenceLow, referenceHigh: input.referenceHigh }, select: resultFields });
      if (!existing) await tx.labOrder.update({ where: { id: orderId }, data: { status: "COMPLETED" } });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.patientId, "LabResult", labResult.id);
      return { labResult, replay: !!existing };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.post("/encounters/:id/lab-orders/:orderId/cancel", async (req, res) => {
    const action = "CANCEL_LAB_ORDER", actor = await actorFor(req, res, action, ["DOCTOR"], "LabOrder");
    const encounterId = parse(id, req.params.id), orderId = parse(id, req.params.orderId); parse(emptyInput, req.body ?? {});
    const order = await operation(actor, res, action, "LabOrder", async tx => {
      const context = await authorizedEncounter(tx, actor, encounterId); requireOpen(context);
      const row = await tx.labOrder.findFirst({ where: { id: orderId, encounterId }, select: orderFields });
      if (!row) throw hidden();
      if (row.status !== "ORDERED" && row.status !== "CANCELLED") throw conflict("Only unclaimed orders can be cancelled");
      const updated = await tx.labOrder.update({ where: { id: orderId }, data: { status: "CANCELLED" }, select: orderFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, context.appointment.patientId, "LabOrder", orderId);
      return updated;
    });
    res.json({ order });
  });
  router.post("/invoices", async (req, res) => {
    const action = "CREATE_INVOICE", actor = await actorFor(req, res, action, ["BILLING_OFFICER"], "Invoice"), input = parse(invoiceInput, req.body);
    const result = await operation(actor, res, action, "Invoice", async tx => {
      await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${input.patientId}::uuid FOR UPDATE`;
      if (!await tx.patient.findUnique({ where: { id: input.patientId }, select: { id: true } })) throw hidden();
      const existing = await tx.invoice.findUnique({ where: { id: input.invoiceId }, select: invoiceFields });
      if (existing && (existing.patientId !== input.patientId || existing.amountMinor !== input.amountMinor || existing.currency !== "INR")) throw conflict("Invoice identifier is already in use");
      const invoice = existing ?? await tx.invoice.create({ data: { id: input.invoiceId, patientId: input.patientId, invoiceNumber: `MC-INV-${input.invoiceId.replace(/-/g, "").toUpperCase()}`, amountMinor: input.amountMinor, currency: "INR" }, select: invoiceFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, input.patientId, "Invoice", invoice.id);
      return { invoice, replay: !!existing };
    });
    res.status(result.replay ? 200 : 201).json(result);
  });
  router.get("/invoices", async (req, res) => {
    const action = "LIST_INVOICES", actor = await actorFor(req, res, action, ["BILLING_OFFICER", "PATIENT"], "Invoice"), q = parse(invoiceQuery, req.query);
    const result = await operation(actor, res, action, "Invoice", async tx => {
      const items = await tx.invoice.findMany({ where: { patientId: q.patientId, status: q.status, ...(actor.role === "PATIENT" ? { patient: { userId: actor.id }, AND: [{ status: { not: "DRAFT" } }] } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (q.page - 1) * q.limit, take: q.limit + 1, select: invoiceFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, undefined, "Invoice");
      return paged(items, q);
    });
    res.json(result);
  });
  router.get("/invoices/:id", async (req, res) => {
    const action = "READ_INVOICE", actor = await actorFor(req, res, action, ["BILLING_OFFICER", "PATIENT"], "Invoice"), invoiceId = parse(id, req.params.id);
    const invoice = await operation(actor, res, action, "Invoice", async tx => {
      const row = await tx.invoice.findFirst({ where: { id: invoiceId, ...(actor.role === "PATIENT" ? { patient: { userId: actor.id }, status: { not: "DRAFT" } } : {}) }, select: invoiceFields });
      if (!row) throw hidden();
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, row.patientId, "Invoice", row.id); return row;
    });
    res.json({ invoice });
  });
  router.patch("/invoices/:id/status", async (req, res) => {
    const action = "UPDATE_INVOICE_STATUS", actor = await actorFor(req, res, action, ["BILLING_OFFICER"], "Invoice");
    const invoiceId = parse(id, req.params.id), input = parse(invoiceChange, req.body);
    const invoice = await operation(actor, res, action, "Invoice", async tx => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId}::uuid FOR UPDATE`;
      const row = await tx.invoice.findUnique({ where: { id: invoiceId }, select: invoiceFields });
      if (!row) throw hidden();
      if (row.status !== input.expectedStatus || !canChangeInvoice(row.status, input.status)) throw conflict("Invalid or stale invoice status transition");
      const updated = await tx.invoice.update({ where: { id: invoiceId }, data: { status: input.status }, select: invoiceFields });
      await audit(tx, res.locals.requestId, action, "ALLOWED", actor.id, row.patientId, "Invoice", row.id);
      return updated;
    });
    res.json({ invoice });
  });
  return router;
}
