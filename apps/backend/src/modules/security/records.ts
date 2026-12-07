import type { PrismaClient, Prisma, ConsentScope, ConsentStatus } from "@prisma/client";
import { ApiError } from "../../middleware/errors.js";
import { audit, type Actor } from "./session.js";
import { canReadClinicalRecord } from "./policy.js";

const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
async function lockPatient(tx: Prisma.TransactionClient, patientId: string) {
  // Consent changes and clinical reads use the same transaction lock.
  await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${patientId}::uuid FOR UPDATE`;
  return tx.patient.findUnique({ where: { id: patientId }, select: { id: true, userId: true } });
}
export function recordService(db: PrismaClient) {
  async function read(actor: Actor, patientId: string, requestId: string) {
    const result = await db.$transaction(async tx => {
      const patient = await lockPatient(tx, patientId);
      const provider = actor.role === "DOCTOR" ? await tx.staff.findUnique({ where: { userId: actor.id }, select: { id: true } }) : null;
      const assignment = provider && patient ? await tx.appointment.findFirst({ where: { patientId, providerId: provider.id, status: { in: ["CHECKED_IN", "IN_PROGRESS"] } }, select: { id: true } }) : null;
      const consent = provider && patient ? await tx.consent.findUnique({ where: { patientId_providerId_scope: { patientId, providerId: provider.id, scope: "CARE" } } }) : null;
      const allowed = !!patient && canReadClinicalRecord(actor.role, patient.userId === actor.id, !!assignment, consent?.status === "GRANTED");
      if (!allowed) {
        await audit(tx, requestId, "READ_CLINICAL_RECORD", "DENIED", actor.id, patient?.id, "Patient", patientId);
        return null;
      }
      const record = await tx.patient.findUniqueOrThrow({ where: { id: patientId }, select: {
        id: true, medicalRecordNumber: true, givenName: true, familyName: true, birthDate: true,
        appointments: { orderBy: { startsAt: "desc" }, take: 20, select: {
          id: true, startsAt: true, endsAt: true, status: true,
          encounter: { select: { id: true, status: true, diagnoses: { take: 50, orderBy: { id: "asc" }, select: { code: true, description: true } },
            medicationOrders: { take: 50, orderBy: { id: "asc" }, select: { medication: true, dose: true, route: true, frequency: true, status: true } },
            labOrders: { where: { status: "COMPLETED" }, take: 50, orderBy: { id: "asc" }, select: { testCode: true, labResult: { select: { value: true, unit: true, recordedAt: true } } } }
          } }
        } }
      } });
      await audit(tx, requestId, "READ_CLINICAL_RECORD", "ALLOWED", actor.id, patientId, "Patient", patientId);
      return record;
    });
    if (!result) throw hidden();
    return result;
  }
  async function changeConsent(actor: Actor, patientId: string, providerId: string, scope: ConsentScope, status: ConsentStatus, requestId: string) {
    const result = await db.$transaction(async tx => {
      const patient = await lockPatient(tx, patientId);
      const provider = patient && actor.role === "PATIENT" && patient.userId === actor.id ? await tx.staff.findFirst({ where: { id: providerId, user: { role: "DOCTOR", active: true } }, select: { id: true } }) : null;
      if (!patient || !provider) {
        await audit(tx, requestId, "CHANGE_CONSENT", "DENIED", actor.id, patient?.id, "Patient", patientId);
        return null;
      }
      const consent = await tx.consent.upsert({ where: { patientId_providerId_scope: { patientId, providerId, scope } }, create: { patientId, providerId, scope, status }, update: { status, changedAt: new Date() } });
      await audit(tx, requestId, `CONSENT_${status}`, "ALLOWED", actor.id, patientId, "Consent", consent.id);
      return consent;
    });
    if (!result) throw hidden();
    return result;
  }
  return { read, changeConsent };
}
