import type { PrismaClient } from "@prisma/client";

// One statement gives all metrics the same PostgreSQL snapshot. Only aggregates leave this API.
export async function loadSnapshot(db: PrismaClient, from: Date, to: Date) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`SET LOCAL statement_timeout = '5000ms'`;
    const rows = await tx.$queryRaw<Record<string, number>[]>`
      WITH bounds AS (SELECT ${from}::timestamptz AS lo, ${to}::timestamptz AS hi),
      cohort AS (
        SELECT a.id, a.status, a."patientId", e."openedAt",
          (SELECT min(ar."occurredAt") FROM "AuditRecord" ar
           WHERE ar."resourceType" = 'Appointment' AND ar."resourceId" = a.id::text
             AND ar."action" = 'APPOINTMENT_CHECKED_IN' AND ar.outcome = 'ALLOWED'
             AND ar."patientId" = a."patientId" AND ar."occurredAt" <= e."openedAt") AS checked
        FROM "Appointment" a LEFT JOIN "Encounter" e ON e."appointmentId" = a.id
        CROSS JOIN bounds b WHERE a."startsAt" >= b.lo AND a."startsAt" < b.hi
      ), ap AS (
        SELECT count(*) FILTER (WHERE status = 'BOOKED')::float8 AS booked,
          count(*) FILTER (WHERE status = 'CHECKED_IN')::float8 AS checked_in,
          count(*) FILTER (WHERE status = 'IN_PROGRESS')::float8 AS in_progress,
          count(*) FILTER (WHERE status = 'COMPLETED')::float8 AS completed,
          count(*) FILTER (WHERE status = 'CANCELLED')::float8 AS cancelled,
          count(*) FILTER (WHERE status = 'NO_SHOW')::float8 AS no_show,
          count(*) FILTER (WHERE status IN ('IN_PROGRESS','COMPLETED') AND checked IS NOT NULL)::float8 AS wait_samples,
          coalesce(sum(extract(epoch FROM ("openedAt" - checked))) FILTER (WHERE status IN ('IN_PROGRESS','COMPLETED') AND checked IS NOT NULL),0)::float8 AS wait_seconds,
          count(DISTINCT "patientId") FILTER (WHERE status IN ('IN_PROGRESS','COMPLETED'))::float8 AS served_patients
        FROM cohort
      ), schedules AS (
        SELECT s."providerId", greatest(s."startsAt", b.lo) AS lo, least(s."endsAt", b.hi) AS hi
        FROM "ProviderSchedule" s CROSS JOIN bounds b
        WHERE s."startsAt" < b.hi AND s."endsAt" > b.lo
      ), capacity AS (
        SELECT coalesce(sum(extract(epoch FROM (hi-lo))),0)::float8 AS scheduled_seconds FROM schedules
      ), occupied AS (
        SELECT coalesce(sum(extract(epoch FROM (least(s.hi,a."endsAt")-greatest(s.lo,a."startsAt")))),0)::float8 AS reserved_seconds
        FROM schedules s JOIN "Appointment" a ON a."providerId" = s."providerId"
          AND a."startsAt" < s.hi AND a."endsAt" > s.lo
          AND a.status NOT IN ('CANCELLED','NO_SHOW')
      ), labs AS (
        SELECT count(*)::float8 AS lab_orders,
          count(*) FILTER (WHERE o.status='COMPLETED' AND r."recordedAt" >= o."createdAt")::float8 AS lab_samples,
          coalesce(sum(extract(epoch FROM (r."recordedAt"-o."createdAt"))) FILTER (WHERE o.status='COMPLETED' AND r."recordedAt" >= o."createdAt"),0)::float8 AS lab_seconds
        FROM "LabOrder" o LEFT JOIN "LabResult" r ON r."labOrderId"=o.id CROSS JOIN bounds b
        WHERE o."createdAt" >= b.lo AND o."createdAt" < b.hi
      ), population AS (
        SELECT count(*) FILTER (WHERE p."createdAt" < b.hi)::float8 AS registered_patients,
          count(*) FILTER (WHERE p."createdAt" >= b.lo AND p."createdAt" < b.hi)::float8 AS new_patients
        FROM "Patient" p CROSS JOIN bounds b
      ) SELECT * FROM ap CROSS JOIN capacity CROSS JOIN occupied CROSS JOIN labs CROSS JOIN population
    `;
    if (!rows[0]) throw new Error("Analytics snapshot missing");
    return rows[0];
  }, { maxWait: 2000, timeout: 7000 });
}
