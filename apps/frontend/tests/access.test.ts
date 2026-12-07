import { describe, expect, it } from "vitest";
import { amountMinor, canOpen, localInstant, roles, tabs } from "../src/lib/access";
describe("Workspace navigation",()=>{
  it("limits operational analytics to administrators",()=>expect(roles.filter(r=>canOpen(r,"Analytics"))).toEqual(["ADMIN"]));
  it("defines a workspace for each role",()=>expect(roles.every(r=>tabs(r).length>0)).toBe(true));
  it("keeps clinical records out of administrative navigation",()=>{expect(canOpen("ADMIN","Encounters")).toBe(false);expect(canOpen("RECEPTIONIST","My records")).toBe(false);});
  it("limits nurse access to supported directories",()=>expect(tabs("NURSE")).toEqual(["Providers","Departments"]));
  it("keeps laboratory and billing operations separate",()=>{expect(canOpen("LAB_TECHNICIAN","Invoices")).toBe(false);expect(canOpen("BILLING_OFFICER","Lab queue")).toBe(false);});
  it("converts currency exactly",()=>{expect(amountMinor("1500.29")).toBe(150029);expect(()=>amountMinor("1.234")).toThrow();expect(()=>amountMinor("0")).toThrow();expect(()=>amountMinor("9999999999")).toThrow();});
  it("converts valid times and rejects malformed values",()=>{expect(localInstant("2026-12-15T09:00:00+05:30")).toBe("2026-12-15T03:30:00.000Z");expect(()=>localInstant("bad")).toThrow();});
});
