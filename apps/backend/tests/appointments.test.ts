import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { bookingInput, rescheduleInput, statusInput, validDuration, transitionAllowed } from "../src/modules/appointments/validation.js";
const base = { bookingId: randomUUID(), patientId: randomUUID(), providerId: randomUUID(), startsAt: "2030-01-01T09:00:00+05:30", endsAt: "2030-01-01T09:30:00+05:30" };
describe("Appointment input and transitions", () => {
  it("normalizes explicit timezone offsets to UTC", () => {
    const data = bookingInput.parse(base);
    expect(data.startsAt.toISOString()).toBe("2030-01-01T03:30:00.000Z");
  });
  it("rejects timestamps without a timezone", () => expect(bookingInput.safeParse({ ...base, startsAt: "2030-01-01T09:00:00" }).success).toBe(false));
  it("rejects inverted and out-of-range durations", () => {
    expect(bookingInput.safeParse({ ...base, endsAt: base.startsAt }).success).toBe(false);
    expect(bookingInput.safeParse({ ...base, endsAt: "2030-01-01T12:00:00+05:30" }).success).toBe(false);
    expect(validDuration(new Date(0), new Date(5 * 60000))).toBe(true);
  });
  it("requires an expected slot on reschedule", () => expect(rescheduleInput.safeParse({ startsAt: base.startsAt, endsAt: base.endsAt }).success).toBe(false));
  it("does not accept a client-supplied booking status", () => expect(bookingInput.safeParse({ ...base, status: "COMPLETED" }).success).toBe(false));
  it("reserves clinical transitions for the encounter workflow", () => expect(statusInput.safeParse({ status: "IN_PROGRESS" }).success).toBe(false));
  it("allows only permitted role and status combinations", () => {
    expect(transitionAllowed("BOOKED", "CHECKED_IN", "RECEPTIONIST")).toBe(true);
    expect(transitionAllowed("BOOKED", "CHECKED_IN", "PATIENT")).toBe(false);
    expect(transitionAllowed("BOOKED", "CANCELLED", "PATIENT")).toBe(true);
    expect(transitionAllowed("CHECKED_IN", "CANCELLED", "RECEPTIONIST")).toBe(false);
    expect(transitionAllowed("BOOKED", "CANCELLED", "ADMIN")).toBe(false);
  });
});
