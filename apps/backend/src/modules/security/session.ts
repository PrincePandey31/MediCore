import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Prisma, PrismaClient, Role } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "../../middleware/errors.js";
import { verifyPassword } from "./password.js";

const issuer = "medicore-api";
const audience = "medicore-web";
export const refreshSeconds = 7 * 24 * 60 * 60;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const newRefresh = (id: string) => `${id}.${randomBytes(32).toString("base64url")}`;
const claims = z.object({ sub: z.string().uuid(), sid: z.string().uuid(), typ: z.literal("access") });
export type Actor = { id: string; role: Role; sessionId: string };
type AuditDb = Pick<Prisma.TransactionClient, "auditRecord">;
export async function audit(db: AuditDb, requestId: string, action: string, outcome: "ALLOWED" | "DENIED", actorId?: string, patientId?: string, resourceType = "AuthSession", resourceId?: string) {
  await db.auditRecord.create({ data: { requestId, action, outcome, actorId, patientId, resourceType, resourceId } });
}
function unauthorized() { return new ApiError(401, "UNAUTHORIZED", "Invalid or expired credentials"); }
function parseRefresh(value: string | undefined) {
  if (!value) return null;
  const [id, secret, extra] = value.split(".");
  if (extra !== undefined || !z.string().uuid().safeParse(id).success || !secret || !/^[A-Za-z0-9_-]{43}$/.test(secret)) return null;
  return { id: id!, hash: digest(value) };
}
export function sessionService(db: PrismaClient, secret: string) {
  function token(userId: string, sessionId: string) {
    return jwt.sign({ sid: sessionId, typ: "access" }, secret, { algorithm: "HS256", subject: userId, issuer, audience, expiresIn: 900 });
  }
  async function login(email: string, password: string, requestId: string) {
    const user = await db.user.findUnique({ where: { email } });
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!user || !user.active || !valid) {
      await audit(db, requestId, "LOGIN", "DENIED");
      throw unauthorized();
    }
    const id = randomUUID();
    const refresh = newRefresh(id);
    const expiresAt = new Date(Date.now() + refreshSeconds * 1000);
    await db.$transaction(async tx => {
      await tx.authSession.create({ data: { id, userId: user.id, refreshHash: digest(refresh), expiresAt } });
      await audit(tx, requestId, "LOGIN", "ALLOWED", user.id, undefined, "AuthSession", id);
    });
    return { accessToken: token(user.id, id), refresh, expiresAt, user: { id: user.id, role: user.role } };
  }
  async function authenticate(header: string | undefined): Promise<Actor> {
    if (!header?.startsWith("Bearer ")) throw unauthorized();
    let payload: z.infer<typeof claims>;
    try { payload = claims.parse(jwt.verify(header.slice(7), secret, { algorithms: ["HS256"], issuer, audience })); }
    catch { throw unauthorized(); }
    const session = await db.authSession.findUnique({ where: { id: payload.sid }, include: { user: true } });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date() || !session.user.active) throw unauthorized();
    return { id: session.userId, role: session.user.role, sessionId: session.id };
  }
  async function rotate(value: string | undefined, requestId: string) {
    const parsed = parseRefresh(value);
    if (!parsed) throw unauthorized();
    // Lock the session so simultaneous refreshes cannot both succeed.
    const result = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "AuthSession" WHERE id = ${parsed.id}::uuid FOR UPDATE`;
      const session = await tx.authSession.findUnique({ where: { id: parsed.id }, include: { user: true } });
      if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.active) return null;
      if (session.refreshHash !== parsed.hash) {
        const used = await tx.usedRefreshToken.findUnique({ where: { hash: parsed.hash } });
        if (used?.sessionId === session.id) {
          await tx.authSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
          await audit(tx, requestId, "REFRESH_REPLAY", "DENIED", session.userId, undefined, "AuthSession", session.id);
        }
        return null;
      }
      const refresh = newRefresh(session.id);
      await tx.usedRefreshToken.create({ data: { hash: parsed.hash, sessionId: session.id } });
      await tx.authSession.update({ where: { id: session.id }, data: { refreshHash: digest(refresh) } });
      await audit(tx, requestId, "REFRESH", "ALLOWED", session.userId, undefined, "AuthSession", session.id);
      return { accessToken: token(session.userId, session.id), refresh, expiresAt: session.expiresAt, user: { id: session.userId, role: session.user.role } };
    });
    if (!result) throw unauthorized(); // Do not roll back a replay revocation.
    return result;
  }
  async function logout(actor: Actor, requestId: string) {
    await db.$transaction(async tx => {
      await tx.authSession.updateMany({ where: { id: actor.sessionId, userId: actor.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit(tx, requestId, "LOGOUT", "ALLOWED", actor.id, undefined, "AuthSession", actor.sessionId);
    });
  }
  return { login, authenticate, rotate, logout };
}
