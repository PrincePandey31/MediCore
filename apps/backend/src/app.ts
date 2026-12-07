import { integrationRoutes } from "./modules/integrations/routes.js";
import { analyticsRoutes } from "./modules/analytics/routes.js";
import { labBillingRoutes } from "./modules/lab-billing/routes.js";
import { encounterRoutes } from "./modules/encounters/routes.js";
import { appointmentRoutes } from "./modules/appointments/routes.js";
import type { PrismaClient } from "@prisma/client";
import { registryRoutes } from "./modules/registry/routes.js";
import { securityRoutes } from "./modules/security/routes.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { AppConfig } from "./config/env.js";
import { requestId } from "./middleware/request-id.js";
import { notFound, errorHandler } from "./middleware/errors.js";

export function createApp(config: AppConfig, checkReady: () => Promise<boolean> = async () => false, prisma?: PrismaClient) {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId, helmet(), cors({ origin: config.WEB_ORIGIN, credentials: true }), express.json({ limit: "128kb" }));

  app.get("/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "healthy", service: "medicore-api" });
  });
  app.get("/ready", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const ready = await Promise.race([
        checkReady(), new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 2000); }),
      ]);
      res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "unavailable", service: "medicore-api" });
    } catch {
      res.status(503).json({ status: "unavailable", service: "medicore-api" });
    } finally { if (timer) clearTimeout(timer); }
  });
  app.get("/api/v1", (_req, res) => {
    res.json({ name: "MediCore API", version: "v1" });
  });
  if (prisma) {
    if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
    app.use("/api/v1", securityRoutes(prisma, config));
    app.use("/api/v1", registryRoutes(prisma, config));
    app.use("/api/v1", appointmentRoutes(prisma, config));
    app.use("/api/v1", encounterRoutes(prisma, config));
    app.use("/api/v1", labBillingRoutes(prisma, config));
    app.use("/api/v1", analyticsRoutes(prisma, config));
    app.use("/api/v1", integrationRoutes(prisma, config));
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
