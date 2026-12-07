import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { audit, sessionService } from "../security/session.js";
import { fetchReport, parseRange } from "./client.js";
import { loadSnapshot } from "./snapshot.js";

export function analyticsRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const sessions = sessionService(db, config.JWT_SECRET);
  const router = Router();
  router.get("/analytics/operations", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const actor = await sessions.authenticate(req.get("Authorization"));
    if (actor.role !== "ADMIN") {
      await audit(db, res.locals.requestId, "READ_ANALYTICS", "DENIED", actor.id, undefined, "OperationalReport");
      throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    }
    const range = parseRange(req.query);
    if (!config.ANALYTICS_SERVICE_TOKEN) throw new ApiError(503, "ANALYTICS_UNAVAILABLE", "Operational analytics is not configured");
    let snapshot;
    try { snapshot = await loadSnapshot(db, range.start, range.end); }
    catch { throw new ApiError(503, "ANALYTICS_UNAVAILABLE", "Operational analytics temporarily unavailable"); }
    const report = await fetchReport(config.ANALYTICS_ORIGIN, config.ANALYTICS_SERVICE_TOKEN, snapshot, res.locals.requestId);
    await audit(db, res.locals.requestId, "READ_ANALYTICS", "ALLOWED", actor.id, undefined, "OperationalReport");
    res.json({ from: range.from, to: range.to, timezone: "UTC", ...report });
  });
  return router;
}
