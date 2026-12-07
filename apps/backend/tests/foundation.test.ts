import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config/env.js";

const app = createApp(readConfig({}), async () => true);
describe("API foundation", () => {
  it("returns a health response and a request ID", async () => {
    const response = await request(app).get("/health").expect(200);
    expect(response.body).toEqual({ status: "healthy", service: "medicore-api" });
    expect(response.headers["x-request-id"]).toMatch(/^[a-f0-9-]{36}$/);
  });
  it("reports dependency readiness", async () => {
    const response = await request(app).get("/ready").expect(200);
    expect(response.body.status).toBe("ready");
    await request(createApp(readConfig({}), async () => false)).get("/ready").expect(503);
    await request(createApp(readConfig({}), async () => { throw new Error("private details"); })).get("/ready").expect(503);
  });
  it("serves the versioned API entry point", async () => {
    const response = await request(app).get("/api/v1").expect(200);
    expect(response.body.version).toBe("v1");
  });
  it("returns a consistent safe error for missing routes", async () => {
    const response = await request(app).get("/api/v1/missing").expect(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.requestId).toBe(response.headers["x-request-id"]);
  });
  it("rejects malformed JSON without returning parser details", async () => {
    const response = await request(app).post("/api/v1").set("Content-Type", "application/json").send('{bad').expect(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
    expect(response.body.error.message).toBe("Request body is not valid JSON");
  });
  it("does not authorize a foreign browser origin via CORS", async () => {
    const response = await request(app).get("/health").set("Origin", "https://untrusted.example");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3100");
  });
  it("rejects invalid ports and origins", () => {
    expect(() => readConfig({ PORT: "0" })).toThrow(/PORT/);
    expect(() => readConfig({ WEB_ORIGIN: "file:///tmp/test" })).toThrow(/WEB_ORIGIN/);
  });
});
