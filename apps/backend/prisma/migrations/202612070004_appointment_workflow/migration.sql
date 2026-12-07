BEGIN;
-- Existing appointments keep a null fingerprint; new API bookings persist the request digest.
ALTER TABLE "Appointment" ADD COLUMN "bookingFingerprint" VARCHAR(64);
ALTER TABLE "Appointment" ADD CONSTRAINT appointment_patient_no_overlap
EXCLUDE USING gist ("patientId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW'));

-- Only one unfulfilled request per patient and doctor.
CREATE UNIQUE INDEX waiting_list_one_active_pair
ON "WaitingListEntry" ("patientId", "providerId") WHERE "fulfilledAt" IS NULL;

COMMIT;
