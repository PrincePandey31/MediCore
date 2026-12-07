# Appointment troubleshooting

- 409 outside availability: check that one availability window fully contains the requested interval. Use explicit timezone offsets and compare UTC instants.
- 409 conflict: check existing doctor and patient bookings. Adjacent intervals are permitted, but overlapping active appointments are not.
- 409 stale update: reload the appointment and use its current startsAt and endsAt as the expected timestamps.
- 404: confirm the authenticated actor owns the patient or is the assigned doctor for reads. Never bypass authorization just to make a request work.
- EPERM during Prisma generate: stop MediCore's Node API and Prisma Studio, then rerun generation. Do not reset the database.

## Migration conflict checks

If the Phase 5 migration fails because of pre-existing data, back up the local database and investigate first. These read-only queries identify conflicts:

```sql
SELECT a.id, b.id, a."patientId"
FROM "Appointment" a JOIN "Appointment" b
ON a."patientId" = b."patientId" AND a.id < b.id
WHERE a.status NOT IN ('CANCELLED','NO_SHOW') AND b.status NOT IN ('CANCELLED','NO_SHOW')
AND a."startsAt" < b."endsAt" AND b."startsAt" < a."endsAt";

SELECT "patientId", "providerId", count(*)
FROM "WaitingListEntry" WHERE "fulfilledAt" IS NULL
GROUP BY "patientId", "providerId" HAVING count(*) > 1;
```

Do not automatically delete rows or change statuses. Inspect the migration status and actual database state; only after reverting any partial migration changes and resolving conflicting synthetic records should an operator mark a failed migration rolled back and retry deployment. Do not use `prisma db push` or `migrate reset` to resolve this.

The isolated test script owns only its randomly named test Compose project. It restores DATABASE_URL and removes that project's volumes after the run. Do not run multiple isolated suites concurrently, because they share port 55472.
