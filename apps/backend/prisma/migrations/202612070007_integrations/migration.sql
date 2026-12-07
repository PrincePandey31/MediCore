BEGIN;
CREATE TABLE "NotificationJob" (
 "id" UUID PRIMARY KEY, "appointmentId" UUID NOT NULL REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "requestedBy" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "channel" TEXT NOT NULL CHECK ("channel" IN ('EMAIL','SMS')),
 "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','DELIVERED','SKIPPED')),
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "deliveredAt" TIMESTAMPTZ(3), "acknowledgedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "NotificationJob_status_createdAt_idx" ON "NotificationJob"("status","createdAt");
COMMIT;
