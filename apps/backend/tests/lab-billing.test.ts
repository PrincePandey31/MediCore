import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { labInput, resultInput, invoiceInput, canChangeInvoice } from "../src/modules/lab-billing/validation.js";
const result = { resultId: randomUUID(), testCode: "DEMO-A", value: "12.345678", unit: "arb.u." };
describe("Lab data validation", () => {
  it("accepts synthetic test codes only", () => {
    expect(labInput.safeParse({ orderId: randomUUID(), testCode: "DEMO-A" }).success).toBe(true);
    expect(labInput.safeParse({ orderId: randomUUID(), testCode: "UNKNOWN" }).success).toBe(false);
  });
  it("accepts exact decimal values and rejects overflow or extra precision", () => {
    expect(resultInput.safeParse(result).success).toBe(true);
    for (const value of ["NaN", "1e3", "1234567890123", "0.0000001", "", 1.5]) expect(resultInput.safeParse({ ...result, value }).success).toBe(false);
  });
  it("rejects the wrong unit and client-supplied patient identifiers", () => {
    expect(resultInput.safeParse({ ...result, unit: "count" }).success).toBe(false);
    expect(resultInput.safeParse({ ...result, patientId: randomUUID() }).success).toBe(false);
  });
  it("requires both reference limits and validates their order without rounding", () => {
    expect(resultInput.safeParse({ ...result, referenceLow: "999999999999.000001", referenceHigh: "999999999999.000000" }).success).toBe(false);
    expect(resultInput.safeParse({ ...result, referenceLow: "-5", referenceHigh: "-2" }).success).toBe(true);
    expect(resultInput.safeParse({ ...result, referenceLow: "1" }).success).toBe(false);
    expect(resultInput.safeParse({ ...result, referenceLow: "invalid", referenceHigh: "2" }).success).toBe(false);
  });
});
describe("Billing validation", () => {
  it("uses positive integer minor units", () => {
    const invoice = { invoiceId: randomUUID(), patientId: randomUUID(), amountMinor: 150000 };
    expect(invoiceInput.safeParse(invoice).success).toBe(true);
    for (const amountMinor of [-1, 0, 1.25, 2147483648, "100"]) expect(invoiceInput.safeParse({ ...invoice, amountMinor }).success).toBe(false);
    expect(invoiceInput.safeParse({ ...invoice, currency: "USD" }).success).toBe(false);
  });
  it("permits only draft issue/void and issued pay/void", () => {
    const states = ["DRAFT", "ISSUED", "PAID", "VOID"];
    const valid = ["DRAFT:ISSUED", "DRAFT:VOID", "ISSUED:PAID", "ISSUED:VOID"];
    for (const a of states) for (const b of states) expect(canChangeInvoice(a, b)).toBe(valid.includes(`${a}:${b}`));
  });
});
