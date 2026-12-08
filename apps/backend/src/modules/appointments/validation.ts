import { z } from "zod";
import { id, instant, pageFields } from "../registry/validation.js";

export function validDuration(start: Date, end: Date) {
  if (!(start instanceof Date) || !(end instanceof Date)) {
    return false;
  }

  if (!Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime())) {
    return false;
  }

  const minutes = (end.getTime() - start.getTime()) / 60000;
  return minutes >= 5 && minutes <= 120;
}
const slot = { startsAt: instant, endsAt: instant };
const duration = (v: { startsAt: Date; endsAt: Date }) => validDuration(v.startsAt, v.endsAt);
export const bookingInput = z.object({ bookingId: id, patientId: id, providerId: id, waitingListId: id.optional(), ...slot }).strict().refine(duration);
export const rescheduleInput = z.object({ expectedStartsAt: instant, expectedEndsAt: instant, ...slot }).strict().refine(duration);
export const statusInput = z.object({ status: z.enum(["CHECKED_IN", "CANCELLED", "NO_SHOW"]) }).strict();
export const waitInput = z.object({ entryId: id, patientId: id, providerId: id }).strict();
export const listInput = z.object({ page: pageFields.page, limit: pageFields.limit, providerId: id.optional(), patientId: id.optional() }).strict();
export const appointmentQuery = z.object({ page: pageFields.page, limit: pageFields.limit, providerId: id.optional(), patientId: id.optional(), status: z.enum(["BOOKED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional() }).strict();
export function transitionAllowed(current: string, target: string, role: string) {
  if (role !== "PATIENT" && role !== "RECEPTIONIST") return false;
  if (target === "CANCELLED") return current === "BOOKED";
  return role === "RECEPTIONIST" && current === "BOOKED" && ["CHECKED_IN", "NO_SHOW"].includes(target);
}

