BEGIN;

-- btree_gist is installed by the clinical foundation migration.
ALTER TABLE "ProviderSchedule"
ADD CONSTRAINT provider_schedule_no_overlap
EXCLUDE USING gist (
  "providerId" WITH =,
  tstzrange("startsAt", "endsAt", '[)') WITH &&
);

COMMIT;
