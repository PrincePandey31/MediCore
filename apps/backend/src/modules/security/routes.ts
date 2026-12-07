import { Router, type Request, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { audit, sessionService } from "./session.js";
import { recordService } from "./records.js";

const loginBody = z.object({ email: z.string().trim().email().max(254).transform(v => v.toLowerCase()), password: z.string().min(1).max(128) }).strict();
const consentBody = z.object({ providerId: z.string().uuid(), scope: z.enum(["CARE", "RECORD_EXCHANGE"]), status: z.enum(["GRANTED", "REVOKED"]) }).strict();
function parse<S extends z.ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, "INVALID_INPUT", "Invalid request data");
  return result.data;
}
const cookieName = "medicore_refresh";
function readCookie(req: Request) {
  const cookies = (req.headers.cookie ?? "").split(";").map(v => v.trim()).filter(v => v.startsWith(`${cookieName}=`));
  return cookies.length === 1 ? cookies[0]!.slice(cookieName.length + 1) : undefined;
}
export function securityRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const router = Router();
  const sessions = sessionService(db, config.JWT_SECRET);
  const records = recordService(db);
  const cookie = { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/v1/auth" };
  router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  function checkOrigin(req: Request) {
    if (req.get("Origin") !== config.WEB_ORIGIN) throw new ApiError(403, "ORIGIN_DENIED", "Request origin is not permitted");
  }
  const limit = rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false,
    handler: (_req, res, next) => next(new ApiError(429, "RATE_LIMITED", "Too many authentication attempts")) });
  function respond(res: Response, result: Awaited<ReturnType<typeof sessions.login>>) {
    res.cookie(cookieName, result.refresh, { ...cookie, maxAge: Math.max(0, result.expiresAt.getTime() - Date.now()) });
    res.json({ accessToken: result.accessToken, expiresIn: 900, user: result.user });
  }
  router.post("/auth/login", limit, async (req, res) => {
    checkOrigin(req);
    const input = parse(loginBody, req.body);
    respond(res, await sessions.login(input.email, input.password, res.locals.requestId));
  });
  router.post("/auth/refresh", limit, async (req, res) => {
    checkOrigin(req);
    respond(res, await sessions.rotate(readCookie(req), res.locals.requestId));
  });
  router.post("/auth/logout", async (req, res) => {
    checkOrigin(req);
    const actor = await sessions.authenticate(req.get("Authorization"));
    await sessions.logout(actor, res.locals.requestId);
    res.clearCookie(cookieName, cookie).status(204).end();
  });
  router.get("/auth/me", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const [patient, staff] = await Promise.all([
      db.patient.findUnique({ where: { userId: actor.id }, select: { id: true } }),
      db.staff.findUnique({ where: { userId: actor.id }, select: { id: true } })
    ]);
    res.json({ id: actor.id, role: actor.role, patientId: patient?.id ?? null, staffId: staff?.id ?? null });
  });
  router.get("/patients/:id/record", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const patientId = parse(z.string().uuid(), req.params.id);
    res.json({ record: await records.read(actor, patientId, res.locals.requestId) });
  });
  router.put("/patients/:id/consent", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    const patientId = parse(z.string().uuid(), req.params.id);
    const input = parse(consentBody, req.body);
    res.json({ consent: await records.changeConsent(actor, patientId, input.providerId, input.scope, input.status, res.locals.requestId) });
  });
  router.get("/audit", async (req, res) => {
    const actor = await sessions.authenticate(req.get("Authorization"));
    if (actor.role !== "ADMIN") {
      await audit(db, res.locals.requestId, "READ_AUDIT", "DENIED", actor.id, undefined, "AuditRecord");
      throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    }
    const query = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), page: z.coerce.number().int().min(1).max(1000).default(1) }).strict(), req.query);
    const rows = await db.$transaction(async tx => {
      const items = await tx.auditRecord.findMany({ orderBy: [{ occurredAt: "desc" }, { id: "desc" }], skip: (query.page - 1) * query.limit, take: query.limit, select: { id: true, actorId: true, action: true, outcome: true, resourceType: true, requestId: true, occurredAt: true } });
      await audit(tx, res.locals.requestId, "READ_AUDIT", "ALLOWED", actor.id, undefined, "AuditRecord");
      return items;
    });
    res.json({ items: rows, page: query.page, limit: query.limit });
  });
  return router;
}
