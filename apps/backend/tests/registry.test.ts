import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { birthDate, patientInput, patientUpdate, staffInput, pageInput, scheduleInput, scheduleQuery } from "../src/modules/registry/validation.js";

describe("Registry validation", () => {
  it("rejects impossible, future and non-ISO birth dates", () => {
    for (const value of ["2001-02-29", "2999-01-01", "01/01/2000", "1899-12-31"]) expect(birthDate.safeParse(value).success).toBe(false);
    expect(birthDate.safeParse("2000-02-29").success).toBe(true);
  });
  it("requires a stable registration UUID and trims names", () => {
    const input = { registrationId: randomUUID(), givenName: " Demo ", familyName: "Patient", birthDate: "2000-01-01" };
    expect(patientInput.parse(input).givenName).toBe("Demo");
    expect(patientInput.safeParse({ ...input, registrationId: "bad" }).success).toBe(false);
    expect(patientInput.safeParse({ ...input, role: "ADMIN" }).success).toBe(false);
  });
  it("does not allow changing identity links or empty patches", () => {
    expect(patientUpdate.safeParse({ userId: randomUUID() }).success).toBe(false);
    expect(patientUpdate.safeParse({ birthDate: "2000-01-01" }).success).toBe(false);
    expect(patientUpdate.safeParse({}).success).toBe(false);
  });
  it("rejects administrative role creation and invalid timezones", () => {
    const input = { account: { email: "doc@example.com", password: "synthetic password" }, displayName: "Demo Doctor", departmentId: randomUUID(), role: "DOCTOR" };
    expect(staffInput.safeParse(input).success).toBe(true);
    expect(staffInput.safeParse({ ...input, role: "ADMIN" }).success).toBe(false);
    expect(staffInput.safeParse({ ...input, timezone: "Mars/Unknown" }).success).toBe(false);
  });
  it("bounds pagination and rejects unknown filters", () => {
    expect(pageInput.parse({ page: "2", limit: "10" })).toMatchObject({ page: 2, limit: 10 });
    for (const input of [{page: "0"}, {limit: "101"}, {passwordHash: "yes"}]) expect(pageInput.safeParse(input).success).toBe(false);
  });
  it("requires timezone-qualified and increasing schedule times", () => {
    const startsAt = "2030-01-01T09:00:00+05:30", endsAt = "2030-01-01T10:00:00+05:30";
    expect(scheduleInput.parse({ startsAt, endsAt }).startsAt.toISOString()).toBe("2030-01-01T03:30:00.000Z");
    expect(scheduleInput.safeParse({ startsAt, endsAt: startsAt }).success).toBe(false);
    expect(scheduleInput.safeParse({ startsAt: "2030-01-01T09:00:00", endsAt }).success).toBe(false);
    expect(scheduleQuery.safeParse({ from: startsAt, to: "2030-03-01T00:00:00Z" }).success).toBe(false);
  });
});
