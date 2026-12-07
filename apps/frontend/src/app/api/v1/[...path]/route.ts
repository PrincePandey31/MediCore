import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Context = { params: Promise<{ path: string[] }> };

// Fixed upstream, never a client-provided host. Keep the refresh cookie same-origin.
async function forward(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const fail = (status: number, message: string) => Response.json({ error: { message } }, { status, headers: { "Cache-Control": "no-store" } });
  if (!path.length || path.some(segment => !/^[a-zA-Z0-9_-]+$/.test(segment))) return fail(400, "Invalid API path");
  const origin = process.env.MEDICORE_WEB_ORIGIN ?? "http://localhost:3100";
  if (request.method !== "GET" && request.headers.get("origin") !== origin) return fail(403, "Request origin is not permitted");
  try {
    const upstream = new URL(process.env.MEDICORE_API_ORIGIN ?? "http://127.0.0.1:5100");
    if (!['http:', 'https:'].includes(upstream.protocol) || upstream.username || upstream.password) return fail(500, "Invalid API configuration");
    const url = new URL(`/api/v1/${path.join('/')}${request.nextUrl.search}`, upstream.origin);
    const headers = new Headers();
    for (const name of ["authorization", "cookie", "content-type", "origin"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    let body: string | undefined;
    if (request.method !== "GET") {
      // Reject oversized inputs before forwarding; bounded streaming avoids a large allocation.
      const reader = request.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder(); let length = 0; body = "";
        while (true) {
          const chunk = await reader.read(); if (chunk.done) break;
          length += chunk.value.byteLength;
          if (length > 128 * 1024) { await reader.cancel(); return fail(413, "Request body too large"); }
          body += decoder.decode(chunk.value, { stream: true });
        }
        body += decoder.decode();
      }
    }
    const result = await fetch(url, { method: request.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30_000) });
    if (result.status >= 300 && result.status < 400) return fail(502, "Unexpected API redirect");
    const responseHeaders = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    for (const name of ["content-type", "x-request-id", "retry-after"]) {
      const value = result.headers.get(name); if (value) responseHeaders.set(name, value);
    }
    for (const cookie of result.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    return new Response(result.status === 204 ? null : result.body, { status: result.status, headers: responseHeaders });
  } catch { return fail(503, "Hospital API unavailable. Check that the backend is running."); }
}
export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
