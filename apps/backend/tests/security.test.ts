import { describe, expect, it } from "vitest";
import { canReadClinicalRecord } from "../src/modules/security/policy.js";
import { hashPassword, verifyPassword } from "../src/modules/security/password.js";

describe("Clinical policy", () => {
  it("allows patients to read only their own record", () => {
    expect(canReadClinicalRecord("PATIENT", true, false, false)).toBe(true);
    expect(canReadClinicalRecord("PATIENT", false, true, true)).toBe(false);
  });
  it("requires both consent and a care relationship for doctors", () => {
    expect(canReadClinicalRecord("DOCTOR", false, true, true)).toBe(true);
    expect(canReadClinicalRecord("DOCTOR", false, false, true)).toBe(false);
    expect(canReadClinicalRecord("DOCTOR", false, true, false)).toBe(false);
  });
  it("does not grant blanket access to other staff", () => {
    for (const role of ["ADMIN", "NURSE", "LAB_TECHNICIAN", "BILLING_OFFICER", "RECEPTIONIST"] as const) expect(canReadClinicalRecord(role, true, true, true)).toBe(false);
  });
});
describe("Password hashing", () => {
  it("uses a distinct salt and rejects incorrect or missing hashes", async () => {
    const a = await hashPassword("synthetic password");
    const b = await hashPassword("synthetic password");
    expect(a).not.toBe(b);
    expect(await verifyPassword("synthetic password", a)).toBe(true);
    expect(await verifyPassword("wrong", a)).toBe(false);
    expect(await verifyPassword("wrong", null)).toBe(false);
  },30000);
});
