import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { PrismaClient, type Role } from "@prisma/client";
import { Worker } from "bullmq";
import { Redis } from "ioredis";
import request from "supertest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config/env.js";
import { hashPassword } from "../src/modules/security/password.js";
import { queueName } from "../src/modules/integrations/queue.js";
import { deliver } from "../src/modules/integrations/delivery.js";
import { signature } from "../src/modules/integrations/contracts.js";

const testUrl = "postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public";
const redisUrl = "redis://127.0.0.1:56482";
if (process.env.DATABASE_URL !== testUrl || process.env.REDIS_URL !== redisUrl || process.env.MEDICORE_PHASE12 !== "isolated") {
  throw new Error("Use the isolated Phase 12 runner; never point this test at development data.");
}
const db = new PrismaClient({ datasourceUrl: testUrl });
const secret = randomBytes(32).toString("hex");
const config = readConfig({ NODE_ENV: "test", JWT_SECRET: randomBytes(32).toString("hex"), REDIS_URL: redisUrl, FHIR_MOCK_TOKEN: randomBytes(32).toString("hex"), NOTIFICATION_WEBHOOK_SECRET: secret });
const api = request(createApp(config, async () => true, db));
const base = "/api/v1", prefix = randomUUID(), password = randomBytes(24).toString("hex");
const get = (route: string, token: string) => api.get(base + route).set("Authorization", token);
const post = (route: string, token: string, body: object = {}) => api.post(base + route).set("Authorization", token).send(body);
const patch = (route: string, token: string, body: object) => api.patch(base + route).set("Authorization", token).send(body);
const put = (route: string, token: string, body: object) => api.put(base + route).set("Authorization", token).send(body);

async function run() {
  const passwordHash = await hashPassword(password);
  const user = (role: Role, label: string) => db.user.create({ data: { role, email: `${prefix}-${label}@medicore.example`, passwordHash } });
  const aUser = await user("PATIENT", "a"), bUser = await user("PATIENT", "b"), doctor = await user("DOCTOR", "doctor"), tech = await user("LAB_TECHNICIAN", "lab"), admin = await user("ADMIN", "admin"), reception = await user("RECEPTIONIST", "rec"), billing = await user("BILLING_OFFICER", "bill"), nurse = await user("NURSE", "nurse");
  const patient = (userId: string, label: string) => db.patient.create({ data: { userId, givenName: "Synthetic", familyName: label, birthDate: new Date("2000-01-01"), medicalRecordNumber: `${prefix}-${label}` } });
  const a = await patient(aUser.id, "A"), b = await patient(bUser.id, "B");
  const department = await db.department.create({ data: { name: prefix } });
  const staff = (userId: string) => db.staff.create({ data: { userId, departmentId: department.id, displayName: "Synthetic staff" } });
  const provider = await staff(doctor.id); await staff(tech.id); await staff(reception.id); await staff(billing.id); await staff(nurse.id);
  async function login(email: string) {
    const response = await api.post(base + "/auth/login").set("Origin", config.WEB_ORIGIN).send({ email, password }).expect(200);
    return `Bearer ${response.body.accessToken}`;
  }
  const ta = await login(aUser.email), tb = await login(bUser.email), td = await login(doctor.email), tl = await login(tech.email), tm = await login(admin.email), tr = await login(reception.email), tf = await login(billing.email), tn = await login(nurse.email);
  const start = Date.now() + 10 * 60000;
  const slot = { startsAt: new Date(start).toISOString(), endsAt: new Date(start + 30 * 60000).toISOString() };
  await db.providerSchedule.create({ data: { providerId: provider.id, startsAt: new Date(start - 60000), endsAt: new Date(start + 120 * 60000) } });
  const bookings = [a,b].map(p => ({ bookingId: randomUUID(), patientId: p.id, providerId: provider.id, ...slot }));
  const outcomes = await Promise.all([post("/appointments", ta, bookings[0]!), post("/appointments", tb, bookings[1]!)]);
  assert.deepEqual(outcomes.map(r => r.status).sort(), [201,409]);
  const winner = outcomes[0]!.status === 201 ? 0 : 1;
  const own = winner === 0 ? a : b, ownToken = winner === 0 ? ta : tb, otherToken = winner === 0 ? tb : ta;
  const booking = bookings[winner]!;
  const appointment = `/appointments/${booking.bookingId}`;
  assert.equal(await db.appointment.count({ where: { providerId: provider.id } }), 1);
  await post("/appointments", ownToken, booking).expect(200);
  await get(appointment, otherToken).expect(404);
  console.log("PASS: competing bookings, ownership and idempotency");

  // Keep the booking active while exercising a real Redis queue and retry.
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  redis.on("error", () => {});
  const jobId = randomUUID();
  let attempts = 0;
  const worker = new Worker(queueName, async job => {
    assert.equal(job.data.jobId, jobId);
    attempts++;
    if (attempts === 1) throw new Error("Controlled sandbox delivery failure");
    const status = await deliver(db, jobId);
    assert.equal(status, "DELIVERED");
    const callback = { jobId, timestamp: Math.floor(Date.now() / 1000), status: "DELIVERED" as const };
    await api.post(base + "/notifications/webhook").set("X-MediCore-Signature", signature(secret, callback)).send(callback).expect(204);
    return { status };
  }, { connection: redis, concurrency: 1 });
  worker.on("error", () => {});
  try {
    await worker.waitUntilReady();
    await post(`${appointment}/notifications`, ownToken, { jobId, channel: "EMAIL" }).expect(202);
    await get(`/notifications/${jobId}`, otherToken).expect(404);
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline && !(await db.notificationJob.findUniqueOrThrow({ where: { id: jobId } })).acknowledgedAt) await sleep(100);
    assert.ok((await db.notificationJob.findUniqueOrThrow({ where: { id: jobId } })).acknowledgedAt, "Webhook receipt not recorded before deadline");
    assert.equal(attempts, 2);
    await post(`${appointment}/notifications`, ownToken, { jobId, channel: "EMAIL" }).expect(202);
    assert.equal(await db.auditRecord.count({ where: { resourceId: jobId, action: "SANDBOX_NOTIFICATION_DELIVERED" } }), 1);
    await api.post(base + "/notifications/webhook").set("X-MediCore-Signature", "0".repeat(64)).send({ jobId, timestamp: Math.floor(Date.now()/1000), status: "DELIVERED" }).expect(401);
  } finally { try { await worker.close(); } finally { redis.disconnect(); } }
  console.log("PASS: Redis queue retry, single receipt, signed callback and privacy");

  await patch(`${appointment}/status`, tr, { status: "CHECKED_IN" }).expect(200);
  const consent = (status: "GRANTED" | "REVOKED") => put(`/patients/${own.id}/consent`, ownToken, { providerId: provider.id, scope: "CARE", status });
  await post(`${appointment}/encounter`, td).expect(404);
  await consent("GRANTED").expect(200);
  const encounter = (await post(`${appointment}/encounter`, td).expect(201)).body.encounter.id as string;
  const route = `/encounters/${encounter}`;
  await get(route, ownToken).expect(200);
  await get(route, otherToken).expect(404);
  for (const token of [tm,tr,tf,tn,tl]) await get(`/patients/${own.id}/record`, token).expect(404);
  await post(`${appointment}/fhir-exchange`, td).expect(404); // CARE is not exchange consent
  const note = "Synthetic race-test note";
  const race = await Promise.all([patch(`${route}/notes`, td, { notes: note, expectedVersion: 0 }), consent("REVOKED")]);
  assert.equal(race[1]!.status, 200);
  assert.ok([200,404].includes(race[0]!.status), `Unexpected concurrent write status ${race[0]!.status}`);
  const persisted = await db.encounter.findUniqueOrThrow({ where: { id: encounter } });
  assert.equal(persisted.version, race[0]!.status === 200 ? 1 : 0);
  await patch(`${route}/notes`, td, { notes: "Must not be saved", expectedVersion: persisted.version }).expect(404);
  const denied = await get(`/patients/${own.id}/record`, td).expect(404);
  assert.equal(denied.body.error.requestId, denied.headers["x-request-id"]);
  assert.ok(await db.auditRecord.count({ where: { requestId: denied.body.error.requestId, action: "READ_CLINICAL_RECORD", outcome: "DENIED" } }));
  await consent("GRANTED").expect(200);
  console.log("PASS: role boundaries, consent race, subsequent denial and audit correlation");

  await post(`${route}/medications`, td, { orderId: randomUUID(), medication: "Synthetic item", dose: "", route: "Demo route", frequency: "Demo frequency" }).expect(400);
  assert.equal(await db.medicationOrder.count({ where: { encounterId: encounter } }), 0);
  const labId = randomUUID();
  await post(`${route}/lab-orders`, td, { orderId: labId, testCode: "DEMO-A" }).expect(201);
  const labRoute = `${route}/lab-orders/${labId}`;
  await post(`${labRoute}/claim`, tl).expect(200);
  const result = { resultId: randomUUID(), testCode: "DEMO-A", value: "12.345678", unit: "arb.u." };
  await post(`${labRoute}/result`, tl, { ...result, value: null }).expect(400);
  await post(`/encounters/${randomUUID()}/lab-orders/${labId}/result`, tl, result).expect(404);
  assert.equal(await db.labResult.count({ where: { labOrderId: labId } }), 0);
  await post(`${labRoute}/result`, tl, result).expect(201);
  await get(`${route}/lab-orders`, otherToken).expect(404);
  await post(`${route}/close`, td).expect(200);
  await get(route, ownToken).expect(200);
  const invoiceId = randomUUID();
  await post("/invoices", tf, { invoiceId, patientId: own.id, amountMinor: 150000 }).expect(201);
  await patch(`/invoices/${invoiceId}/status`, tf, { expectedStatus: "DRAFT", status: "ISSUED" }).expect(200);
  await get(`/invoices/${invoiceId}`, ownToken).expect(200);
  await get(`/invoices/${invoiceId}`, otherToken).expect(404);
  const audit = await get("/audit", tm).expect(200);
  assert.ok(audit.body.items.length > 0);
  assert.ok(!JSON.stringify(audit.body).includes(note));
  await get("/audit", ownToken).expect(403);
  await post("/auth/logout", ownToken).set("Origin", config.WEB_ORIGIN).expect(204);
  await get(route, ownToken).expect(401);
  console.log("PASS: invalid prescriptions, missing/mismatched lab results, billing ownership and logout");
}
run().catch(error => { console.error(error instanceof Error ? error.message : "Capstone failed"); process.exitCode = 1; }).finally(() => db.$disconnect());
