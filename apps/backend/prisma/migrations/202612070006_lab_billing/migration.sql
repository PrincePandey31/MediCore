BEGIN;
ALTER TABLE "LabOrder" ADD COLUMN "assignedLabStaffId" UUID;
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_assignedLabStaffId_fkey"
  FOREIGN KEY ("assignedLabStaffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "LabOrder_assignedLabStaffId_status_idx" ON "LabOrder" ("assignedLabStaffId", "status");
COMMIT;
