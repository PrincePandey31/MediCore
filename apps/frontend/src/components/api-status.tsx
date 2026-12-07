"use client";
import { useState } from "react";

type Status = "idle" | "checking" | "online" | "offline";
const labels: Record<Status, string> = { idle: "Not checked", checking: "Checking connection...", online: "API reachable", offline: "API unavailable" };
export function ApiStatus() {
  const [status, setStatus] = useState<Status>("idle");
  async function check() {
    setStatus("checking");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:5100";
      const response = await fetch(`${base}/health`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const body = await response.json();
      setStatus(response.ok && body.status === "healthy" && body.service === "medicore-api" ? "online" : "offline");
    } catch { setStatus("offline"); }
  }
  return <section className="rounded-2xl border border-slate-200 bg-white p-6">
    <h2 className="text-lg font-semibold">Service connection</h2>
    <p className="mt-2 text-sm text-slate-600" role="status">{labels[status]}</p>
    <button type="button" onClick={check} disabled={status === "checking"} className="mt-5 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50">Check API</button>
  </section>;
}
