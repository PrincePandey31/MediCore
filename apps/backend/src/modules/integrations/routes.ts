import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { parse } from "../registry/validation.js";
import { audit, sessionService } from "../security/session.js";
import { bundle } from "./fhir.js";
import { callback, channel, uuid, validSignature } from "./contracts.js";
import { enqueue } from "./queue.js";
const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
const unavailable = () => new ApiError(503, "INTEGRATION_UNAVAILABLE", "Sandbox integration temporarily unavailable");
export function integrationRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET required");
  const sessions = sessionService(db, config.JWT_SECRET), router = Router();
  router.post("/appointments/:id/fhir-exchange", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const id = parse(uuid, req.params.id);
    if (actor.role !== "DOCTOR") throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    if (!config.FHIR_MOCK_TOKEN) throw unavailable();
    const result = await db.$transaction(async tx => {
      const a = await tx.appointment.findFirst({ where: { id, provider: { userId: actor.id }, status: { in: ["CHECKED_IN", "IN_PROGRESS"] } } });
      if (a) await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${a.patientId}::uuid FOR UPDATE`;
      const allowed = a && await tx.consent.findUnique({ where: { patientId_providerId_scope: { patientId: a.patientId, providerId: a.providerId, scope: "RECORD_EXCHANGE" } } });
      const current = a && await tx.appointment.findFirst({ where: { id, providerId: a.providerId, status: { in: ["CHECKED_IN", "IN_PROGRESS"] } } });
      if (!a || !current || allowed?.status !== "GRANTED") {
        await audit(tx, res.locals.requestId, "FHIR_EXCHANGE", "DENIED", actor.id, a?.patientId, "Appointment", id); return null;
      }
      const payload = await bundle(tx, id);
      try {
        const response = await fetch(`${config.FHIR_ORIGIN}/fhir`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.FHIR_MOCK_TOKEN}` }, body: JSON.stringify(payload), signal: AbortSignal.timeout(2000), redirect: "error" });
        if (!response.ok) throw unavailable();
        await response.body?.cancel();
      } catch { throw unavailable(); }
      await audit(tx, res.locals.requestId, "FHIR_EXCHANGE", "ALLOWED", actor.id, a.patientId, "Appointment", id);
      return payload.entry.length;
    }, { timeout: 6000 });
    if (result === null) throw hidden();
    res.json({ sandbox: true, resources: result });
  });
  router.post("/appointments/:id/notifications", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const appointmentId = parse(uuid, req.params.id), input = parse(z.object({ jobId: uuid, channel }).strict(), req.body);
    if (actor.role !== "PATIENT" && actor.role !== "RECEPTIONIST") throw new ApiError(403,"FORBIDDEN","Access is not permitted");
    if (!config.REDIS_URL) throw unavailable();
    const row = await db.$transaction(async tx => {
      const a = await tx.appointment.findFirst({ where: { id: appointmentId, ...(actor.role === "PATIENT" ? { patient: { userId: actor.id } } : {}) } });
      if (!a) throw hidden();
      await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${appointmentId}::uuid FOR UPDATE`;
      const current = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
      if (current.status !== "BOOKED") throw new ApiError(409,"CONFLICT","Appointment is not booked");
      const job = await tx.notificationJob.upsert({ where: { id: input.jobId }, create: { id: input.jobId, appointmentId, channel: input.channel, requestedBy: actor.id }, update: {} });
      if (job.requestedBy !== actor.id || job.appointmentId !== appointmentId || job.channel !== input.channel) throw new ApiError(409,"CONFLICT","Job identifier already used");
      await audit(tx, res.locals.requestId, "QUEUE_NOTIFICATION", "ALLOWED", actor.id, a.patientId, "NotificationJob", job.id);
      return job;
    });
    if (row.status === "PENDING") { try { await enqueue(config.REDIS_URL, row.id); } catch { throw unavailable(); } }
    res.status(202).json({ id: row.id, status: row.status, sandbox: true });
  });
  router.get("/notifications/:id", async (req,res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const id = parse(uuid,req.params.id);
    const row = await db.notificationJob.findFirst({ where: { id, ...(actor.role === "ADMIN" ? {} : { requestedBy: actor.id }) }, select: { id:true,channel:true,status:true,deliveredAt:true,acknowledgedAt:true } });
    if (!row) throw hidden(); res.json({ ...row, sandbox:true });
  });
  router.post("/notifications/webhook", async (req,res) => {
    const input = parse(callback,req.body);
    if (!config.NOTIFICATION_WEBHOOK_SECRET || !validSignature(config.NOTIFICATION_WEBHOOK_SECRET,input,req.get("X-MediCore-Signature") ?? "")) throw new ApiError(401,"UNAUTHORIZED","Invalid callback signature");
    const row = await db.notificationJob.findUnique({where:{id:input.jobId}});
    if (!row || row.status !== "DELIVERED") throw hidden();
    await db.notificationJob.updateMany({where:{id:input.jobId,status:"DELIVERED",acknowledgedAt:null},data:{acknowledgedAt:new Date()}});
    res.status(204).end();
  });
  router.post("/notifications/:id/retry", async (req,res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    if (actor.role !== "ADMIN") throw new ApiError(403,"FORBIDDEN","Access is not permitted");
    const id = parse(uuid,req.params.id), row = await db.notificationJob.findUnique({where:{id}});
    if (!row) throw hidden(); if (!config.REDIS_URL) throw unavailable();
    if (row.status === "PENDING" || (row.status === "DELIVERED" && !row.acknowledgedAt)) { try { await enqueue(config.REDIS_URL,id); } catch { throw unavailable(); } }
    await audit(db,res.locals.requestId,"RETRY_NOTIFICATION","ALLOWED",actor.id,undefined,"NotificationJob",id);
    res.status(202).json({id,status:row.status});
  });
  return router;
}
