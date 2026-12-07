import type { Role } from "@prisma/client";

// A role is not, on its own, a relationship with a patient.
export function canReadClinicalRecord(role: Role, ownRecord: boolean, assigned: boolean, consent: boolean): boolean {
  if (role === "PATIENT") return ownRecord;
  if (role === "DOCTOR") return assigned && consent;
  return false;
}
