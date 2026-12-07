BEGIN;
ALTER TABLE "Encounter" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Encounter" ADD CONSTRAINT encounter_version_nonnegative CHECK ("version" >= 0);
-- Scheduled slots do not account for an encounter that runs over time.
CREATE UNIQUE INDEX appointment_one_active_encounter_per_provider ON "Appointment" ("providerId") WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX appointment_one_active_encounter_per_patient ON "Appointment" ("patientId") WHERE "status" = 'IN_PROGRESS';
COMMIT;
