import { randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { Prisma, type PrismaClient, type Role } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import { ApiError } from "../../middleware/errors.js";
import { audit, sessionService } from "../security/session.js";
import { hashPassword } from "../security/password.js";
import { parse, id, patientInput, patientUpdate, departmentInput, staffInput, staffUpdate, pageInput, staffQuery, scheduleInput, scheduleQuery } from "./validation.js";

const hidden = () => new ApiError(404, "NOT_FOUND", "Record not found");
const conflict = () => new ApiError(409, "CONFLICT", "Record already exists or conflicts with existing data");
const patientFields = { id: true, medicalRecordNumber: true, givenName: true, familyName: true, birthDate: true } as const;
const staffFields = { id: true, displayName: true, departmentId: true, timezone: true, department: { select: { name: true } }, user: { select: { role: true, active: true } } } as const;
const scheduleFields = { id: true, providerId: true, startsAt: true, endsAt: true } as const;
const paging = (q: {page: number; limit: number}) => ({ skip: (q.page - 1) * q.limit, take: q.limit + 1 });
function page<T>(items: T[], q: {page: number; limit: number}) { return { items: items.slice(0, q.limit), page: q.page, limit: q.limit, hasMore: items.length > q.limit }; }
async function write<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (["P2002", "P2003", "P2004"].includes(error.code)) throw conflict();
      if (error.code === "P2025") throw hidden();
    }
    throw error;
  }
}
export function registryRoutes(db: PrismaClient, config: AppConfig) {
  if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required");
  const sessions = sessionService(db, config.JWT_SECRET);
  const router = Router();
  router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  async function actorFor(req: Request, res: Response, action: string, roles?: Role[]) {
    const actor = await sessions.authenticate(req.get("Authorization"));
    if (roles && !roles.includes(actor.role)) {
      await audit(db, res.locals.requestId, action, "DENIED", actor.id, undefined, "Registry");
      throw new ApiError(403, "FORBIDDEN", "Access is not permitted");
    }
    return actor;
  }
  router.post("/patients", async (req, res) => {
    const actor = await actorFor(req, res, "REGISTER_PATIENT", ["RECEPTIONIST"]);
    const input = parse(patientInput, req.body);
    // The client-generated registration UUID prevents duplicate creation after a lost response.
    const passwordHash = input.account ? await hashPassword(input.account.password) : undefined;
    const patient = await write(() => db.$transaction(async tx => {
      const account = input.account ? await tx.user.create({ data: { email: input.account.email, passwordHash, role: "PATIENT" } }) : null;
      const row = await tx.patient.create({ data: { id: input.registrationId, medicalRecordNumber: `MC-${randomBytes(12).toString("hex").toUpperCase()}`, givenName: input.givenName, familyName: input.familyName, birthDate: new Date(`${input.birthDate}T00:00:00Z`), userId: account?.id }, select: patientFields });
      await audit(tx, res.locals.requestId, "REGISTER_PATIENT", "ALLOWED", actor.id, row.id, "Patient", row.id);
      return row;
    }));
    res.status(201).json({ patient });
  });
  router.get("/patients", async (req, res) => {
    const actor = await actorFor(req, res, "LIST_PATIENTS", ["RECEPTIONIST"]);
    const q = parse(pageInput, req.query);
    const result = await db.$transaction(async tx => {
      const rows = await tx.patient.findMany({ where: q.q ? { OR: [{ givenName: { contains: q.q, mode: "insensitive" } }, { familyName: { contains: q.q, mode: "insensitive" } }, { medicalRecordNumber: { equals: q.q, mode: "insensitive" } }] } : {}, select: patientFields, orderBy: [{ familyName: "asc" }, { id: "asc" }], ...paging(q) });
      await audit(tx, res.locals.requestId, "LIST_PATIENTS", "ALLOWED", actor.id, undefined, "Patient");
      return rows;
    });
    res.json(page(result, q));
  });
  router.get("/patients/:id", async (req, res) => {
    const actor = await actorFor(req, res, "READ_PATIENT_PROFILE", ["RECEPTIONIST", "PATIENT"]);
    const patientId = parse(id, req.params.id);
    const result = await db.$transaction(async tx => {
      const patient = await tx.patient.findFirst({ where: { id: patientId, ...(actor.role === "PATIENT" ? { userId: actor.id } : {}) }, select: patientFields });
      await audit(tx, res.locals.requestId, "READ_PATIENT_PROFILE", patient ? "ALLOWED" : "DENIED", actor.id, patient?.id, "Patient", patientId);
      return patient;
    });
    if (!result) throw hidden();
    res.json({ patient: result });
  });
  router.patch("/patients/:id", async (req, res) => {
    const actor = await actorFor(req, res, "UPDATE_PATIENT_PROFILE", ["RECEPTIONIST", "PATIENT"]);
    const patientId = parse(id, req.params.id);
    const input = parse(patientUpdate, req.body);
    const result = await db.$transaction(async tx => {
      const updated = await tx.patient.updateMany({ where: { id: patientId, ...(actor.role === "PATIENT" ? { userId: actor.id } : {}) }, data: input });
      if (!updated.count) { await audit(tx, res.locals.requestId, "UPDATE_PATIENT_PROFILE", "DENIED", actor.id, undefined, "Patient", patientId); return null; }
      const patient = await tx.patient.findUniqueOrThrow({ where: { id: patientId }, select: patientFields });
      await audit(tx, res.locals.requestId, "UPDATE_PATIENT_PROFILE", "ALLOWED", actor.id, patientId, "Patient", patientId);
      return patient;
    });
    if (!result) throw hidden();
    res.json({ patient: result });
  });
  router.get("/departments", async (req, res) => {
    await actorFor(req, res, "LIST_DEPARTMENTS");
    const q = parse(pageInput, req.query);
    res.json(page(await db.department.findMany({ where: q.q ? { name: { contains: q.q, mode: "insensitive" } } : {}, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }], ...paging(q) }), q));
  });
  router.post("/departments", async (req, res) => {
    const actor = await actorFor(req, res, "CREATE_DEPARTMENT", ["ADMIN"]);
    const input = parse(departmentInput, req.body);
    const department = await write(() => db.$transaction(async tx => {
      const row = await tx.department.create({ data: input, select: { id: true, name: true } });
      await audit(tx, res.locals.requestId, "CREATE_DEPARTMENT", "ALLOWED", actor.id, undefined, "Department", row.id);
      return row;
    }));
    res.status(201).json({ department });
  });
  router.patch("/departments/:id", async (req, res) => {
    const actor = await actorFor(req, res, "UPDATE_DEPARTMENT", ["ADMIN"]);
    const departmentId = parse(id, req.params.id);
    const input = parse(departmentInput, req.body);
    const department = await write(() => db.$transaction(async tx => {
      const row = await tx.department.update({ where: { id: departmentId }, data: input, select: { id: true, name: true } });
      await audit(tx, res.locals.requestId, "UPDATE_DEPARTMENT", "ALLOWED", actor.id, undefined, "Department", row.id);
      return row;
    }));
    res.json({ department });
  });
  router.get("/staff", async (req, res) => {
    await actorFor(req, res, "LIST_STAFF", ["ADMIN"]);
    const q = parse(staffQuery, req.query);
    const rows = await db.staff.findMany({ where: { departmentId: q.departmentId, ...(q.q ? { displayName: { contains: q.q, mode: "insensitive" } } : {}) }, select: staffFields, orderBy: [{ displayName: "asc" }, { id: "asc" }], ...paging(q) });
    res.json(page(rows, q));
  });
  router.post("/staff", async (req, res) => {
    const actor = await actorFor(req, res, "CREATE_STAFF", ["ADMIN"]);
    const input = parse(staffInput, req.body);
    const passwordHash = await hashPassword(input.account.password);
    const staff = await write(() => db.$transaction(async tx => {
      const department = await tx.department.findUnique({ where: { id: input.departmentId }, select: { id: true } });
      if (!department) throw hidden();
      const account = await tx.user.create({ data: { email: input.account.email, passwordHash, role: input.role } });
      const row = await tx.staff.create({ data: { userId: account.id, departmentId: department.id, displayName: input.displayName, timezone: input.timezone }, select: staffFields });
      await audit(tx, res.locals.requestId, "CREATE_STAFF", "ALLOWED", actor.id, undefined, "Staff", row.id);
      return row;
    }));
    res.status(201).json({ staff });
  });
  router.patch("/staff/:id", async (req, res) => {
    const actor = await actorFor(req, res, "UPDATE_STAFF", ["ADMIN"]);
    const staffId = parse(id, req.params.id);
    const input = parse(staffUpdate, req.body);
    const staff = await write(() => db.$transaction(async tx => {
      if (input.departmentId && !await tx.department.findUnique({ where: { id: input.departmentId }, select: { id: true } })) throw hidden();
      const row = await tx.staff.update({ where: { id: staffId }, data: input, select: staffFields });
      await audit(tx, res.locals.requestId, "UPDATE_STAFF", "ALLOWED", actor.id, undefined, "Staff", row.id);
      return row;
    }));
    res.json({ staff });
  });
  router.get("/providers", async (req, res) => {
    await actorFor(req, res, "LIST_PROVIDERS");
    const q = parse(staffQuery, req.query);
    const rows = await db.staff.findMany({ where: { departmentId: q.departmentId, user: { role: "DOCTOR", active: true }, ...(q.q ? { displayName: { contains: q.q, mode: "insensitive" } } : {}) }, select: { id: true, displayName: true, departmentId: true, timezone: true, department: { select: { name: true } } }, orderBy: [{ displayName: "asc" }, { id: "asc" }], ...paging(q) });
    res.json(page(rows, q));
  });
  router.get("/providers/:id/schedules", async (req, res) => {
    await actorFor(req, res, "LIST_SCHEDULES");
    const providerId = parse(id, req.params.id);
    const q = parse(scheduleQuery, req.query);
    if (!await db.staff.findFirst({ where: { id: providerId, user: { role: "DOCTOR", active: true } }, select: { id: true } })) throw hidden();
    const rows = await db.providerSchedule.findMany({ where: { providerId, startsAt: { lt: q.to }, endsAt: { gt: q.from } }, select: scheduleFields, orderBy: [{ startsAt: "asc" }, { id: "asc" }], ...paging(q) });
    res.json(page(rows, q));
  });
  router.post("/providers/:id/schedules", async (req, res) => {
    const actor = await actorFor(req, res, "CREATE_SCHEDULE", ["ADMIN", "DOCTOR"]);
    const providerId = parse(id, req.params.id);
    const input = parse(scheduleInput, req.body);
    if (input.startsAt <= new Date()) throw new ApiError(400, "INVALID_INPUT", "Availability must start in the future");
    const result = await write(() => db.$transaction(async tx => {
      // Serialize schedule writers for one doctor before checking the interval.
      await tx.$queryRaw`SELECT id FROM "Staff" WHERE id = ${providerId}::uuid FOR UPDATE`;
      const provider = await tx.staff.findFirst({ where: { id: providerId, user: { role: "DOCTOR", active: true }, ...(actor.role === "DOCTOR" ? { userId: actor.id } : {}) }, select: { id: true } });
      if (!provider) { await audit(tx, res.locals.requestId, "CREATE_SCHEDULE", "DENIED", actor.id, undefined, "Staff", providerId); return null; }
      if (await tx.providerSchedule.findFirst({ where: { providerId, startsAt: { lt: input.endsAt }, endsAt: { gt: input.startsAt } }, select: { id: true } })) throw conflict();
      const row = await tx.providerSchedule.create({ data: { providerId, ...input }, select: scheduleFields });
      await audit(tx, res.locals.requestId, "CREATE_SCHEDULE", "ALLOWED", actor.id, undefined, "ProviderSchedule", row.id);
      return row;
    }));
    if (!result) throw hidden();
    res.status(201).json({ schedule: result });
  });
  return router;
}
