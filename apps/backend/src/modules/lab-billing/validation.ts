import { z } from "zod";
import { id, pageFields } from "../registry/validation.js";

// These codes and units are intentionally fictional; no clinical interpretation is made.
export const testUnits = { "DEMO-A": "arb.u.", "DEMO-B": "count" } as const;
export const labInput = z.object({ orderId: id, testCode: z.enum(["DEMO-A", "DEMO-B"]) }).strict();
const decimalPattern = /^-?(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/;
const decimal = z.string().regex(decimalPattern);
export const resultInput = z.object({ resultId: id, testCode: labInput.shape.testCode, value: decimal,
  unit: z.enum(["arb.u.", "count"]), referenceLow: decimal.optional(), referenceHigh: decimal.optional() }).strict().superRefine((v, ctx) => {
  if (v.unit !== testUnits[v.testCode]) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Unit does not match test code" });
  if ((v.referenceLow === undefined) !== (v.referenceHigh === undefined) ||
    (v.referenceLow !== undefined && v.referenceHigh !== undefined && decimalPattern.test(v.referenceLow) && decimalPattern.test(v.referenceHigh) && scaled(v.referenceLow) > scaled(v.referenceHigh)))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid reference range" });
});
function scaled(value: string) {
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  return (value.startsWith("-") ? -1n : 1n) * (BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0")));
}
export const page = z.object({ page: pageFields.page, limit: pageFields.limit }).strict();
export const invoiceStatus = z.enum(["DRAFT", "ISSUED", "PAID", "VOID"]);
export const invoiceInput = z.object({ invoiceId: id, patientId: id, amountMinor: z.number().int().min(1).max(2147483647) }).strict();
export const invoiceQuery = page.extend({ patientId: id.optional(), status: invoiceStatus.optional() }).strict();
export const invoiceChange = z.object({ expectedStatus: invoiceStatus, status: invoiceStatus }).strict();
export function canChangeInvoice(from: string, to: string) {
  return (from === "DRAFT" && ["ISSUED", "VOID"].includes(to)) || (from === "ISSUED" && ["PAID", "VOID"].includes(to));
}
