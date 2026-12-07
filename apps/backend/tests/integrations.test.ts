import { describe,it,expect } from "vitest";
import { randomUUID } from "node:crypto";
import { signature,validSignature,callback,resource,appointmentStatus } from "../src/modules/integrations/contracts.js";
const key="a".repeat(64), now=Date.now(), data={jobId:randomUUID(),timestamp:Math.floor(now/1000),status:"DELIVERED" as const};
describe("Sandbox contracts",()=>{
 it("accepts a valid signature",()=>expect(validSignature(key,data,signature(key,data),now)).toBe(true));
 it("rejects altered job IDs",()=>expect(validSignature(key,{...data,jobId:randomUUID()},signature(key,data),now)).toBe(false));
 it("rejects expired callbacks",()=>expect(validSignature(key,data,signature(key,data),now+301000)).toBe(false));
 it("rejects malformed signatures",()=>expect(validSignature(key,data,"bad",now)).toBe(false));
 it("rejects additional callback fields",()=>expect(callback.safeParse({...data,extra:true}).success).toBe(false));
 it("restricts FHIR resource types",()=>expect(resource.safeParse({resourceType:"Unknown",id:randomUUID()}).success).toBe(false));
 it("maps appointment statuses",()=>expect(appointmentStatus.NO_SHOW).toBe("noshow"));
});
