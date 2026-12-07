import { z } from "zod";
import { ApiError } from "../../middleware/errors.js";
const count = z.number().int().nonnegative();
const minutes = z.number().finite().nonnegative();
export const reportSchema = z.object({
  appointments: z.object({ total: count, statuses: z.object({ BOOKED: count, CHECKED_IN: count, IN_PROGRESS: count, COMPLETED: count, CANCELLED: count, NO_SHOW: count }).strict(), scheduled_minutes: minutes, reserved_minutes: minutes, utilization_percent: z.number().min(0).max(100).nullable(), wait_samples: count, wait_missing: count, mean_wait_minutes: minutes.nullable() }).strict(),
  laboratory: z.object({ orders: count, turnaround_samples: count, without_turnaround: count, mean_turnaround_minutes: minutes.nullable() }).strict(),
  population: z.object({ registered_patients: count, new_patients: count, served_patients: count }).strict(),
}).strict();
export function parseRange(query: unknown) {
  const parsed = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict().safeParse(query);
  if (!parsed.success) throw new ApiError(400, "INVALID_RANGE", "Use from and to dates (YYYY-MM-DD, UTC)");
  const { from, to } = parsed.data;
  const start = new Date(`${from}T00:00:00Z`), end = new Date(`${to}T00:00:00Z`);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || start.toISOString().slice(0,10) !== from || end.toISOString().slice(0,10) !== to || +end <= +start || +end - +start > 31 * 86400000)
    throw new ApiError(400, "INVALID_RANGE", "Select a valid range of 1 to 31 days (end exclusive)");
  return { start, end, from, to };
}
export async function fetchReport(origin: string, token: string, snapshot: Record<string, number>, requestId: string, transport: typeof fetch = fetch) {
  try {
    const response = await transport(new URL("/internal/v1/operational-report", origin), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Request-ID": requestId },
      body: JSON.stringify(snapshot), redirect: "error", signal: AbortSignal.timeout(4000), cache: "no-store",
    });
    if (!response.ok) throw new Error("Analytics request failed");
    return reportSchema.parse(await response.json());
  } catch { throw new ApiError(503, "ANALYTICS_UNAVAILABLE", "Operational analytics temporarily unavailable"); }
}
