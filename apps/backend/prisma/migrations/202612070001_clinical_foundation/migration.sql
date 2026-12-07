BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE "Role" AS ENUM ('PATIENT', 'RECEPTIONIST', 'DOCTOR', 'NURSE', 'LAB_TECHNICIAN', 'BILLING_OFFICER', 'ADMIN');

CREATE TYPE "AppointmentStatus" AS ENUM ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

CREATE TYPE "EncounterStatus" AS ENUM ('OPEN', 'CLOSED');

CREATE TYPE "OrderStatus" AS ENUM ('ORDERED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

CREATE TYPE "ConsentScope" AS ENUM ('CARE', 'RECORD_EXCHANGE');

CREATE TYPE "ConsentStatus" AS ENUM ('GRANTED', 'REVOKED');

CREATE TABLE "User" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "email" TEXT NOT NULL,
  CONSTRAINT "User_email_key" UNIQUE ("email"),
  "passwordHash" TEXT,
  "role" "Role" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "Department" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  CONSTRAINT "Department_name_key" UNIQUE ("name")
);

CREATE TABLE "Patient" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" UUID,
  CONSTRAINT "Patient_userId_key" UNIQUE ("userId"),
  CONSTRAINT "Patient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "medicalRecordNumber" TEXT NOT NULL,
  CONSTRAINT "Patient_medicalRecordNumber_key" UNIQUE ("medicalRecordNumber"),
  "givenName" TEXT NOT NULL,
  "familyName" TEXT NOT NULL,
  "birthDate" DATE NOT NULL
);

CREATE TABLE "Staff" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" UUID NOT NULL,
  CONSTRAINT "Staff_userId_key" UNIQUE ("userId"),
  CONSTRAINT "Staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "departmentId" UUID NOT NULL,
  CONSTRAINT "Staff_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "displayName" TEXT NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata'
);

CREATE INDEX "Staff_departmentId_idx" ON "Staff" ("departmentId");

CREATE TABLE "ProviderSchedule" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "providerId" UUID NOT NULL,
  CONSTRAINT "ProviderSchedule_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ProviderSchedule_check_1" CHECK ("endsAt" > "startsAt")
);

CREATE INDEX "ProviderSchedule_providerId_startsAt_idx" ON "ProviderSchedule" ("providerId", "startsAt");

CREATE TABLE "Appointment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "patientId" UUID NOT NULL,
  CONSTRAINT "Appointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "providerId" UUID NOT NULL,
  CONSTRAINT "Appointment_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  "status" "AppointmentStatus" NOT NULL DEFAULT 'BOOKED',
  CONSTRAINT "Appointment_check_1" CHECK ("endsAt" > "startsAt")
);

CREATE INDEX "Appointment_patientId_startsAt_idx" ON "Appointment" ("patientId", "startsAt");

CREATE INDEX "Appointment_providerId_startsAt_idx" ON "Appointment" ("providerId", "startsAt");

CREATE TABLE "WaitingListEntry" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "patientId" UUID NOT NULL,
  CONSTRAINT "WaitingListEntry_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "providerId" UUID NOT NULL,
  CONSTRAINT "WaitingListEntry_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fulfilledAt" TIMESTAMPTZ(3)
);

CREATE INDEX "WaitingListEntry_providerId_requestedAt_idx" ON "WaitingListEntry" ("providerId", "requestedAt");

CREATE TABLE "Encounter" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "appointmentId" UUID NOT NULL,
  CONSTRAINT "Encounter_appointmentId_key" UNIQUE ("appointmentId"),
  CONSTRAINT "Encounter_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" "EncounterStatus" NOT NULL DEFAULT 'OPEN',
  "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMPTZ(3),
  "notes" TEXT,
  CONSTRAINT "Encounter_check_1" CHECK (("status" = 'OPEN' AND "closedAt" IS NULL) OR ("status" = 'CLOSED' AND "closedAt" IS NOT NULL AND "closedAt" >= "openedAt"))
);

CREATE TABLE "Diagnosis" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "encounterId" UUID NOT NULL,
  CONSTRAINT "Diagnosis_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "Encounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "code" TEXT NOT NULL,
  "description" TEXT NOT NULL
);

CREATE INDEX "Diagnosis_encounterId_idx" ON "Diagnosis" ("encounterId");

CREATE TABLE "MedicationOrder" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "encounterId" UUID NOT NULL,
  CONSTRAINT "MedicationOrder_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "Encounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "medication" TEXT NOT NULL,
  "dose" TEXT NOT NULL,
  "route" TEXT NOT NULL,
  "frequency" TEXT NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'ORDERED',
  CONSTRAINT "MedicationOrder_check_1" CHECK (length(trim("dose")) > 0)
);

CREATE INDEX "MedicationOrder_encounterId_idx" ON "MedicationOrder" ("encounterId");

CREATE TABLE "LabOrder" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "encounterId" UUID NOT NULL,
  CONSTRAINT "LabOrder_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "Encounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "testCode" TEXT NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'ORDERED'
);

CREATE INDEX "LabOrder_encounterId_idx" ON "LabOrder" ("encounterId");

CREATE INDEX "LabOrder_status_idx" ON "LabOrder" ("status");

CREATE TABLE "LabResult" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "labOrderId" UUID NOT NULL,
  CONSTRAINT "LabResult_labOrderId_key" UNIQUE ("labOrderId"),
  CONSTRAINT "LabResult_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "LabOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "value" DECIMAL(18,6) NOT NULL,
  "unit" TEXT NOT NULL,
  "referenceLow" DECIMAL(18,6),
  "referenceHigh" DECIMAL(18,6),
  "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabResult_check_1" CHECK (length(trim("unit")) > 0),
  CONSTRAINT "LabResult_check_2" CHECK ("referenceLow" IS NULL OR "referenceHigh" IS NULL OR "referenceLow" <= "referenceHigh")
);

CREATE TABLE "Invoice" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "patientId" UUID NOT NULL,
  CONSTRAINT "Invoice_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "invoiceNumber" TEXT NOT NULL,
  CONSTRAINT "Invoice_invoiceNumber_key" UNIQUE ("invoiceNumber"),
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT "Invoice_check_1" CHECK ("amountMinor" >= 0),
  CONSTRAINT "Invoice_check_2" CHECK ("currency" ~ '^[A-Z]{3}$')
);

CREATE INDEX "Invoice_patientId_status_idx" ON "Invoice" ("patientId", "status");

CREATE TABLE "Consent" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "patientId" UUID NOT NULL,
  CONSTRAINT "Consent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "providerId" UUID NOT NULL,
  CONSTRAINT "Consent_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "scope" "ConsentScope" NOT NULL,
  "status" "ConsentStatus" NOT NULL DEFAULT 'GRANTED',
  "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Consent_patientId_providerId_scope_key" UNIQUE ("patientId", "providerId", "scope")
);

CREATE INDEX "Consent_providerId_status_idx" ON "Consent" ("providerId", "status");

CREATE TABLE "AuditRecord" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" UUID,
  CONSTRAINT "AuditRecord_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "patientId" UUID,
  CONSTRAINT "AuditRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "action" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT,
  "outcome" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditRecord_check_1" CHECK ("outcome" IN ('ALLOWED', 'DENIED', 'FAILED'))
);

CREATE INDEX "AuditRecord_patientId_occurredAt_idx" ON "AuditRecord" ("patientId", "occurredAt");

CREATE INDEX "AuditRecord_actorId_occurredAt_idx" ON "AuditRecord" ("actorId", "occurredAt");

CREATE INDEX "AuditRecord_requestId_idx" ON "AuditRecord" ("requestId");

-- Half-open intervals allow adjacent appointments. Cancelled/no-show slots are reusable.
ALTER TABLE "Appointment" ADD CONSTRAINT appointment_provider_no_overlap
  EXCLUDE USING gist ("providerId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW'));

COMMIT;
