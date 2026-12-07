import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
export const uuid = z.string().uuid();
export const channel = z.enum(["EMAIL", "SMS"]);
export const callback = z.object({ jobId: uuid, timestamp: z.number().int().positive(), status: z.literal("DELIVERED") }).strict();
export type Callback = z.infer<typeof callback>;
export function signature(secret: string, data: Callback) {
  return createHmac("sha256", secret).update(`${data.jobId}.${data.timestamp}.${data.status}`).digest("hex");
}
export function validSignature(secret: string, data: Callback, supplied: string, now = Date.now()) {
  if (!/^[a-f0-9]{64}$/.test(supplied) || Math.abs(now - data.timestamp * 1000) > 300000) return false;
  return timingSafeEqual(Buffer.from(signature(secret, data), "hex"), Buffer.from(supplied, "hex"));
}
export const resourceTypes = z.enum(["Patient", "Appointment", "Encounter", "Observation"]);
export const resource = z.object({ resourceType: resourceTypes, id: uuid }).passthrough();
export const appointmentStatus = { BOOKED: "booked", CHECKED_IN: "checked-in", IN_PROGRESS: "fulfilled", COMPLETED: "fulfilled", CANCELLED: "cancelled", NO_SHOW: "noshow" } as const;
