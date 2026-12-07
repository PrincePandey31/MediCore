import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config/env.js";

const isolated = "postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public";
const mode = process.argv[2];
if (process.env.DATABASE_URL !== isolated || process.env.MEDICORE_PHASE12 !== "isolated" || !["down", "up"].includes(mode ?? "")) throw new Error("Run via Phase 12 isolated test runner only");
const db = new PrismaClient({ datasourceUrl: isolated + "&connect_timeout=2" });
const config = readConfig({ NODE_ENV: "test", JWT_SECRET: randomBytes(32).toString("hex") });
const api = request(createApp(config, async () => { await db.$queryRaw`SELECT 1`; return true; }, db));
async function run() {
  await api.get("/health").expect(200);
  const ready = await api.get("/ready").expect(mode === "down" ? 503 : 200);
  assert.equal(ready.body.status, mode === "down" ? "unavailable" : "ready");
  if (mode === "down") {
    const failed = await api.post("/api/v1/auth/login").set("Origin", config.WEB_ORIGIN).send({ email: "outage@medicore.example", password: "synthetic-outage-probe" }).expect(500);
    assert.equal(failed.body.error.message, "Unexpected server error");
    assert.equal(failed.body.error.requestId, failed.headers["x-request-id"]);
    assert.ok(!JSON.stringify(failed.body).includes("postgresql"));
  } else {
    // The recovered database should retain the capstone records from before the stop.
    assert.ok(await db.appointment.count() > 0);
  }
  console.log(`PASS: database ${mode === "down" ? "outage readiness and safe error" : "recovery and retained records"}`);
}
run().catch(error => { console.error(error instanceof Error ? error.message : "Outage check failed"); process.exitCode = 1; }).finally(() => db.$disconnect());
