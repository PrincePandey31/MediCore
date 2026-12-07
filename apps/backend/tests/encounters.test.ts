import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { diagnosisInput, medicationInput, notesInput, orderChange } from "../src/modules/encounters/validation.js";
import { canStartEncounter, canCloseEncounter, canChangeMedication, doctorCanAccess } from "../src/modules/encounters/workflow.js";
const medication = { orderId: randomUUID(), medication: "Synthetic item", dose: "Demo dose", route: "Demo route", frequency: "Demo frequency" };
describe("Clinical encounter rules", () => {
  it("requires check-in before starting", () => {
    expect(canStartEncounter("CHECKED_IN")).toBe(true);
    for (const state of ["BOOKED", "CANCELLED", "COMPLETED", "IN_PROGRESS", "NO_SHOW"]) expect(canStartEncounter(state)).toBe(false);
  });
  it("only closes an open encounter with an in-progress appointment", () => {
    expect(canCloseEncounter("IN_PROGRESS", "OPEN")).toBe(true);
    expect(canCloseEncounter("IN_PROGRESS", "CLOSED")).toBe(false);
    expect(canCloseEncounter("CHECKED_IN", "OPEN")).toBe(false);
  });
  it("requires assignment, consent and active care", () => {
    expect(doctorCanAccess(true, true, true)).toBe(true);
    expect(doctorCanAccess(false, true, true)).toBe(false);
    expect(doctorCanAccess(true, false, true)).toBe(false);
    expect(doctorCanAccess(true, true, false)).toBe(false);
  });
  it("requires a nonnegative note version and nonempty notes", () => {
    expect(notesInput.safeParse({ notes: "Demo note", expectedVersion: 0 }).success).toBe(true);
    expect(notesInput.safeParse({ notes: "Demo note" }).success).toBe(false);
    expect(notesInput.safeParse({ notes: " ", expectedVersion: 0 }).success).toBe(false);
    expect(notesInput.safeParse({ notes: "Demo note", expectedVersion: -1 }).success).toBe(false);
  });
  it("rejects malformed diagnoses and unknown fields", () => {
    const data = { diagnosisId: randomUUID(), code: "DEMO-01", description: "Synthetic assessment label" };
    expect(diagnosisInput.safeParse(data).success).toBe(true);
    expect(diagnosisInput.safeParse({ ...data, code: "<bad>" }).success).toBe(false);
    expect(diagnosisInput.safeParse({ ...data, patientId: randomUUID() }).success).toBe(false);
  });
  it("rejects blank medication details and client supplied state", () => {
    expect(medicationInput.safeParse(medication).success).toBe(true);
    expect(medicationInput.safeParse({ ...medication, dose: " " }).success).toBe(false);
    expect(medicationInput.safeParse({ ...medication, status: "COMPLETED" }).success).toBe(false);
  });
  it("accepts only explicit medication states", () => {
    expect(orderChange.safeParse({ expectedStatus: "ORDERED", status: "IN_PROGRESS" }).success).toBe(true);
    expect(orderChange.safeParse({ status: "CANCELLED" }).success).toBe(false);
    expect(orderChange.safeParse({ expectedStatus: "ORDERED", status: "ISSUED" }).success).toBe(false);
  });
  it("enforces forward-only medication transitions", () => {
    expect(canChangeMedication("ORDERED", "IN_PROGRESS")).toBe(true);
    expect(canChangeMedication("ORDERED", "CANCELLED")).toBe(true);
    expect(canChangeMedication("IN_PROGRESS", "COMPLETED")).toBe(true);
    expect(canChangeMedication("IN_PROGRESS", "CANCELLED")).toBe(true);
    expect(canChangeMedication("ORDERED", "COMPLETED")).toBe(false);
    expect(canChangeMedication("CANCELLED", "ORDERED")).toBe(false);
    expect(canChangeMedication("COMPLETED", "IN_PROGRESS")).toBe(false);
  });
});
