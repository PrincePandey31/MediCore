import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/medicore_dev") {
  throw new Error("The synthetic seed is restricted to the local medicore_dev database");
}
const db = new PrismaClient();
async function seed() {
  await db.$transaction(async tx => {
    const department = await tx.department.upsert({ where: { name: "General Medicine (Demo)" }, update: {}, create: { name: "General Medicine (Demo)" } });
    const doctor = await tx.user.upsert({ where: { email: "doctor@medicore.example" }, update: {}, create: { email: "doctor@medicore.example", role: "DOCTOR", active: false } });
    const staff = await tx.staff.upsert({ where: { userId: doctor.id }, update: {}, create: { userId: doctor.id, departmentId: department.id, displayName: "Demo Doctor" } });
    for (const number of [1, 2]) {
      const user = await tx.user.upsert({ where: { email: `patient${number}@medicore.example` }, update: {}, create: { email: `patient${number}@medicore.example`, role: "PATIENT", active: false } });
      const patient = await tx.patient.upsert({ where: { medicalRecordNumber: `DEMO-00${number}` }, update: {}, create: { userId: user.id, medicalRecordNumber: `DEMO-00${number}`, givenName: "Synthetic", familyName: `Patient ${number}`, birthDate: new Date("1990-01-01T00:00:00Z") } });
      await tx.consent.upsert({ where: { patientId_providerId_scope: { patientId: patient.id, providerId: staff.id, scope: "CARE" } }, update: {}, create: { patientId: patient.id, providerId: staff.id, scope: "CARE" } });
    }
  });
  console.log("Synthetic department, staff, patients and consents are ready. Demo accounts are disabled.");
}
seed().catch(() => { console.error("Seed failed; check database configuration and migration status."); process.exitCode = 1; }).finally(() => db.$disconnect());
