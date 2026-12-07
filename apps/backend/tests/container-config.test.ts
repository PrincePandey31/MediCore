import { describe, it, expect } from "vitest";
import { readConfig } from "../src/config/env.js";

describe("Container integration configuration", () => {
  it("keeps the local FHIR default", () => expect(readConfig({}).FHIR_ORIGIN).toBe("http://127.0.0.1:8200"));
  it("accepts a service DNS origin", () => expect(readConfig({ FHIR_ORIGIN: "http://fhir:8200" }).FHIR_ORIGIN).toBe("http://fhir:8200"));
  it.each(["file:///tmp/a", "http://fhir:8200/path", "http://u:p@fhir:8200"])("rejects %s", origin => {
    expect(() => readConfig({ FHIR_ORIGIN: origin })).toThrow(/FHIR_ORIGIN/);
  });
});
