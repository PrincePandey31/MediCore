import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { AppConfig } from "./config/env.js";
import { requestId } from "./middleware/request-id.js";
import { notFound, errorHandler } from "./middleware/errors.js";

export function createApp(config: AppConfig) {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId, helmet(), cors({ origin: config.WEB_ORIGIN }), express.json({ limit: "128kb" }));

  app.get("/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "healthy", service: "medicore-api" });
  });
  // This phase has no database or Redis dependency yet.
  app.get("/ready", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "ready", service: "medicore-api", scope: "process-only" });
  });
  app.get("/api/v1", (_req, res) => {
    res.json({ name: "MediCore API", version: "v1" });
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
