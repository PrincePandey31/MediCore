import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const expected = "postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public";
if (process.env.DATABASE_URL !== expected) throw new Error("Use the isolated Phase 2 test script.");
const db = new PrismaClient();
const run = randomUUID();
const at = (hour: number) => new Date(Date.UTC(2030, 0, 1, hour));
async function rejectsSql(operation: () => Promise<unknown>, code: string) {
  await assert.rejects(operation, (error: unknown) => {
    const e = error as { code?: string; meta?: { code?: string } };
    return e.code === "P2010" && e.meta?.code === code;
  });
}
async function main() {
  const department = await db.department.create({ data: { name: run } });
  const user = await db.user.create({ data: { email: `${run}@medicore.example`, role: "DOCTOR", active: false } });
  const provider = await db.staff.create({ data: { userId: user.id, departmentId: department.id, displayName: "Synthetic Doctor" } });
  const patient = await db.patient.create({ data: { medicalRecordNumber: run, givenName: "Synthetic", familyName: "Test", birthDate: new Date("1990-01-01") } });
  const insert = (start: Date, end: Date, status = "BOOKED") => db.$executeRaw`
    INSERT INTO "Appointment" ("patientId", "providerId", "startsAt", "endsAt", "status")
    VALUES (${patient.id}::uuid, ${provider.id}::uuid, ${start}, ${end}, ${status}::"AppointmentStatus")`;
  await insert(at(9), at(10));
  await insert(at(10), at(11));
  console.log("PASS: adjacent appointments are accepted");
  await rejectsSql(() => insert(at(9), at(10)), "23P01");
  await rejectsSql(() => insert(at(12), at(11)), "23514");
  await insert(at(9), at(10), "CANCELLED");
  console.log("PASS: overlap, invalid interval and cancelled booking rules");
  const race = await Promise.allSettled([insert(at(13), at(14)), insert(at(13), at(14))]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  const loser = race.find(r => r.status === "rejected");
  const failureCode = loser?.status === "rejected" ? loser.reason.meta?.code : null;
  assert.ok(["23P01", "40P01"].includes(failureCode), `Unexpected conflict error: ${failureCode}`);
  assert.equal(await db.appointment.count({ where: { providerId: provider.id, startsAt: at(13) } }), 1);
  console.log("PASS: concurrent bookings allow exactly one writer");
  await rejectsSql(() => db.$executeRaw`INSERT INTO "Invoice" ("patientId", "invoiceNumber", "amountMinor") VALUES (${patient.id}::uuid, ${run}, -1)`, "23514");
  await rejectsSql(() => db.$executeRaw`INSERT INTO "Invoice" ("patientId", "invoiceNumber", "amountMinor") VALUES (${randomUUID()}::uuid, ${run}, 100)`, "23503");
  console.log("PASS: invoice amount and foreign key integrity");
  await db.consent.create({ data: { patientId: patient.id, providerId: provider.id, scope: "CARE" } });
  await rejectsSql(() => db.$executeRaw`INSERT INTO "Consent" ("patientId", "providerId", "scope") VALUES (${patient.id}::uuid, ${provider.id}::uuid, 'CARE')`, "23505");
  console.log("PASS: duplicate consent rejected");
  const appointment = await db.appointment.findFirstOrThrow({ where: { providerId: provider.id, status: "BOOKED" } });
  const encounter = await db.encounter.create({ data: { appointmentId: appointment.id } });
  const lab = await db.labOrder.create({ data: { encounterId: encounter.id, testCode: "DEMO-TEST" } });
  await db.labResult.create({ data: { labOrderId: lab.id, value: 5, unit: "demo-unit" } });
  await rejectsSql(() => db.$executeRaw`INSERT INTO "LabResult" ("labOrderId", "value", "unit") VALUES (${lab.id}::uuid, 6, 'demo-unit')`, "23505");
  console.log("PASS: a lab order has at most one result");
  const before = await db.auditRecord.count({ where: { requestId: run } });
  await assert.rejects(db.$transaction(async tx => {
    await tx.auditRecord.create({ data: { actorId: user.id, patientId: patient.id, action: "DEMO", resourceType: "Patient", resourceId: patient.id, outcome: "ALLOWED", requestId: run } });
    throw new Error("rollback demonstration");
  }), /rollback demonstration/);
  assert.equal(await db.auditRecord.count({ where: { requestId: run } }), before);
  console.log("PASS: failed transaction rolls back audit insert");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
