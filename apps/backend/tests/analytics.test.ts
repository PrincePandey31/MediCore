import { describe, expect, it } from "vitest";
import { fetchReport, parseRange } from "../src/modules/analytics/client.js";
const sample = { appointments: { total: 0, statuses: { BOOKED: 0, CHECKED_IN: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 }, scheduled_minutes: 0, reserved_minutes: 0, utilization_percent: null, wait_samples: 0, wait_missing: 0, mean_wait_minutes: null }, laboratory: { orders: 0, turnaround_samples: 0, without_turnaround: 0, mean_turnaround_minutes: null }, population: { registered_patients: 0, new_patients: 0, served_patients: 0 } };
describe("Operational analytics", () => {
  it("uses UTC and an exclusive upper bound", () => expect(parseRange({from:"2026-12-01",to:"2026-12-08"}).end.toISOString()).toBe("2026-12-08T00:00:00.000Z"));
  it.each([{from:"2026-02-30",to:"2026-03-02"},{from:"2026-12-01",to:"2026-12-01"},{from:"2026-01-01",to:"2026-03-01"},{from:"2026-12-01",to:"2026-12-08",patientId:"x"}])("rejects bad range %o", q => expect(()=>parseRange(q)).toThrow());
  it("authenticates service requests and validates the result", async () => {
    const transport: typeof fetch = async (url, options) => {
      expect(String(url)).toBe("http://127.0.0.1:8100/internal/v1/operational-report");
      expect(new Headers(options?.headers).get("authorization")).toBe("Bearer demo");
      expect(options?.redirect).toBe("error"); expect(options?.signal).toBeDefined();
      return Response.json(sample);
    };
    expect(await fetchReport("http://127.0.0.1:8100","demo",{},"request",transport)).toEqual(sample);
  });
  it("fails safely on a bad upstream response", async () => {
    await expect(fetchReport("http://127.0.0.1:8100","demo",{},"request",async()=>Response.json({ private: "value" }))).rejects.toMatchObject({status:503});
  });
  it("fails safely on a network error", async () => {
    await expect(fetchReport("http://127.0.0.1:8100","demo",{},"request",async()=>{throw new Error("private details");})).rejects.toMatchObject({status:503});
  });
});
