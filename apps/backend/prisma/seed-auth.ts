import "dotenv/config";
import { PrismaClient, type Role } from "@prisma/client";
import { hashPassword } from "../src/modules/security/password.js";

const url = process.env.DATABASE_URL;
const password = process.env.MEDICORE_DEMO_PASSWORD;
const target = url ? new URL(url) : undefined;
const localDev = target?.hostname === "127.0.0.1" && target.pathname === "/medicore_dev" && process.env.NODE_ENV !== "production";
const localContainer = target?.hostname === "postgres" && target.pathname === "/medicore_container" && process.env.MEDICORE_LOCAL_CONTAINER_DEMO === "1" && /^http:\/\/localhost:\d+$/.test(process.env.WEB_ORIGIN ?? "");
if (!localDev && !localContainer) throw new Error("Demo accounts are restricted to explicitly enabled local synthetic databases");
if (!password || password.length < 12 || password.length > 128) throw new Error("Set a local demo password of 12-128 characters");
const db = new PrismaClient();
const accounts: { email: string; role: Role; name: string }[] = [
  { email: "patient1", role: "PATIENT", name: "Synthetic Patient 1" },
  { email: "patient2", role: "PATIENT", name: "Synthetic Patient 2" },
  { email: "doctor", role: "DOCTOR", name: "Demo Doctor" },
  { email: "nurse", role: "NURSE", name: "Demo Nurse" },
  { email: "receptionist", role: "RECEPTIONIST", name: "Demo Receptionist" },
  { email: "lab", role: "LAB_TECHNICIAN", name: "Demo Lab Technician" },
  { email: "billing", role: "BILLING_OFFICER", name: "Demo Billing Officer" },
  { email: "admin", role: "ADMIN", name: "Demo Administrator" },
];
async function seed() {
  const hashes: string[] = [];
  for (const account of accounts) hashes.push(await hashPassword(password!));
  await db.$transaction(async tx => {
    const department = await tx.department.upsert({ where: { name: "General Medicine (Demo)" }, update: {}, create: { name: "General Medicine (Demo)" } });
    for (const [index, account] of accounts.entries()) {
      const email = `${account.email}@medicore.example`;
      const existing = await tx.user.findUnique({ where: { email } });
      if (existing && existing.role !== account.role) throw new Error("Existing demo account has an unexpected role");
      const user = await tx.user.upsert({ where: { email }, create: { email, role: account.role, active: true, passwordHash: hashes[index]! }, update: { active: true, passwordHash: hashes[index]! } });
      await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (account.role !== "PATIENT") await tx.staff.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, departmentId: department.id, displayName: account.name } });
      else {
        const number = account.email.slice(-1);
        const patient = await tx.patient.upsert({ where: { medicalRecordNumber: `DEMO-00${number}` }, update: {}, create: { userId: user.id, medicalRecordNumber: `DEMO-00${number}`, givenName: "Synthetic", familyName: `Patient ${number}`, birthDate: new Date("1990-01-01") } });
        if (patient.userId !== user.id) throw new Error("Unexpected demo patient link");
      }
    }
    const patient = await tx.patient.findUniqueOrThrow({ where: { medicalRecordNumber: "DEMO-001" } });
    const doctor = await tx.staff.findFirstOrThrow({ where: { user: { email: "doctor@medicore.example" } } });
    await tx.consent.upsert({ where: { patientId_providerId_scope: { patientId: patient.id, providerId: doctor.id, scope: "CARE" } }, create: { patientId: patient.id, providerId: doctor.id, scope: "CARE", status: "GRANTED" }, update: {} });
    // Stable fixture, not a live booking. Do not reset existing workflow state.
    await tx.appointment.upsert({ where: { id: "00000000-0000-4000-8000-000000000031" }, update: {}, create: { id: "00000000-0000-4000-8000-000000000031", patientId: patient.id, providerId: doctor.id, startsAt: new Date("2026-12-07T09:00:00Z"), endsAt: new Date("2026-12-07T09:30:00Z"), status: "CHECKED_IN" } });
  });
  console.log("Local demo accounts enabled. Existing demo sessions revoked. Patient 1 has a synthetic care assignment.");
}
seed().catch(() => { console.error("Demo seed failed; verify the local database and fixture conflicts."); process.exitCode = 1; }).finally(() => db.$disconnect());
