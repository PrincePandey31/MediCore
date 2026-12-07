// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "../src/app/api/v1/[...path]/route";
const context = (path: string[]) => ({params: Promise.resolve({path})});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe("Same-origin API bridge",()=>{
  it("rejects cross-origin mutations without forwarding",async()=>{
    vi.stubEnv("MEDICORE_WEB_ORIGIN","http://localhost:3100");const upstream=vi.fn();vi.stubGlobal("fetch",upstream);
    const result=await POST(new NextRequest("http://localhost:3100/api/v1/auth/refresh",{method:"POST",headers:{origin:"https://untrusted.example"}}),context(["auth","refresh"]));
    expect(result.status).toBe(403);expect(upstream).not.toHaveBeenCalled();
  });
  it("relays the session cookie and disables caching",async()=>{
    vi.stubEnv("MEDICORE_WEB_ORIGIN","http://localhost:3100");vi.stubEnv("MEDICORE_API_ORIGIN","http://127.0.0.1:5100");
    const upstream=vi.fn(async()=>new Response(JSON.stringify({accessToken:"test"}),{headers:{"content-type":"application/json","set-cookie":"medicore_refresh=test; HttpOnly; SameSite=Strict; Path=/api/v1/auth"}}));vi.stubGlobal("fetch",upstream);
    const result=await POST(new NextRequest("http://localhost:3100/api/v1/auth/refresh",{method:"POST",headers:{origin:"http://localhost:3100",cookie:"medicore_refresh=previous"}}),context(["auth","refresh"]));
    expect(result.status).toBe(200);expect(result.headers.get("set-cookie")).toContain("HttpOnly");expect(result.headers.get("cache-control")).toBe("no-store");expect(upstream).toHaveBeenCalledTimes(1);
  });
  it("returns a safe error when the API is unavailable",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>{throw new Error("private upstream detail");}));
    const result=await GET(new NextRequest("http://localhost:3100/api/v1/providers"),context(["providers"]));expect(result.status).toBe(503);expect(await result.text()).not.toContain("private upstream detail");
  });
});
