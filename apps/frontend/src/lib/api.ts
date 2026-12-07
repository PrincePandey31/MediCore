import { z } from "zod";
import { roles, type Session } from "./access";
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function api<T>(path: string, token?: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`/api/v1${path}`, { method, credentials: "same-origin", cache: "no-store", headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  const result = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(response.status, result?.error?.message ?? `Request failed (${response.status})`);
  return result as T;
}
const loginResult = z.object({ accessToken: z.string().min(1) });
const profileResult = z.object({ id: z.string(), role: z.enum(roles), patientId: z.string().nullable(), staffId: z.string().nullable() });
export const credentials = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });
export async function signIn(email: string, password: string): Promise<Session> {
  const { accessToken } = loginResult.parse(await api("/auth/login", undefined, "POST", credentials.parse({email, password})));
  return { token: accessToken, profile: profileResult.parse(await api("/auth/me", accessToken)) };
}
export async function restore(): Promise<Session> {
  const rotate = async () => {
    const { accessToken } = loginResult.parse(await api("/auth/refresh", undefined, "POST"));
    return { token: accessToken, profile: profileResult.parse(await api("/auth/me", accessToken)) };
  };
  // Explicit user action, serialized across tabs where Web Locks is supported.
  return navigator.locks ? navigator.locks.request("medicore-refresh", rotate) : rotate();
}
