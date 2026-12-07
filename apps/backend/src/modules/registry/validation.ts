import { z } from "zod";
import { ApiError } from "../../middleware/errors.js";

export function parse<S extends z.ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, "INVALID_INPUT", "Invalid request data");
  return result.data;
}
export const id = z.string().uuid();
const name = z.string().trim().min(1).max(100);
export const birthDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= "1900-01-01" && value <= new Date().toISOString().slice(0, 10);
}, "Invalid birth date");
const credentials = z.object({ email: z.string().trim().email().max(254).transform(v => v.toLowerCase()), password: z.string().min(12).max(128) }).strict();
export const patientInput = z.object({ registrationId: id, givenName: name, familyName: name, birthDate, account: credentials.optional() }).strict();
export const patientUpdate = z.object({ givenName: name.optional(), familyName: name.optional() }).strict().refine(v => Object.keys(v).length > 0);
export const departmentInput = z.object({ name }).strict();
const timezone = z.string().min(1).max(80).refine(v => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; } });
export const staffInput = z.object({ account: credentials, displayName: name, departmentId: id, role: z.enum(["RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECHNICIAN", "BILLING_OFFICER"]), timezone: timezone.default("Asia/Kolkata") }).strict();
export const staffUpdate = z.object({ displayName: name.optional(), departmentId: id.optional(), timezone: timezone.optional() }).strict().refine(v => Object.keys(v).length > 0);
export const pageFields = { page: z.coerce.number().int().min(1).max(1000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25), q: z.string().trim().min(1).max(100).optional() };
export const pageInput = z.object(pageFields).strict();
export const staffQuery = z.object({ ...pageFields, departmentId: id.optional() }).strict();
export const instant = z.string().datetime({ offset: true }).transform(v => new Date(v));
export const scheduleInput = z.object({ startsAt: instant, endsAt: instant }).strict().refine(v => v.endsAt > v.startsAt && v.endsAt.getTime() - v.startsAt.getTime() <= 86400000);
export const scheduleQuery = z.object({ from: instant, to: instant, page: pageFields.page, limit: pageFields.limit }).strict().refine(v => v.to > v.from && v.to.getTime() - v.from.getTime() <= 31 * 86400000);
