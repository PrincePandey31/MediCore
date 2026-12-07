import type { Prisma } from "@prisma/client";
import { appointmentStatus } from "./contracts.js";
export async function bundle(tx: Prisma.TransactionClient, appointmentId: string) {
  const a = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { patient: true, encounter: { include: { labOrders: { where: { status: "COMPLETED" }, include: { labResult: true }, take: 50, orderBy: { id: "asc" } } } } } });
  const patient = { resourceType: "Patient", id: a.patientId, active: true, name: [{ given: ["Synthetic"], family: "Patient" }] };
  const subject = { reference: `Patient/${a.patientId}` };
  const appointment = { resourceType: "Appointment", id: a.id, status: appointmentStatus[a.status], start: a.startsAt.toISOString(), end: a.endsAt.toISOString(), participant: [{ actor: subject, status: "accepted" }, { actor: { reference: `Practitioner/${a.providerId}` }, status: "accepted" }] };
  const resources: Record<string, unknown>[] = [patient, appointment];
  if (a.encounter) {
    const e = a.encounter;
    resources.push({ resourceType: "Encounter", id: e.id, status: e.status === "OPEN" ? "in-progress" : "finished", class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB" }, subject, appointment: [{ reference: `Appointment/${a.id}` }], period: { start: e.openedAt.toISOString(), ...(e.closedAt ? { end: e.closedAt.toISOString() } : {}) } });
    for (const order of e.labOrders) if (order.labResult) {
      const r = order.labResult;
      resources.push({ resourceType: "Observation", id: r.id, status: "final", code: { text: order.testCode }, subject, encounter: { reference: `Encounter/${e.id}` }, effectiveDateTime: r.recordedAt.toISOString(), valueQuantity: { value: Number(r.value), unit: r.unit } });
    }
  }
  return { resourceType: "Bundle", type: "collection", entry: resources.map(resource => ({ resource })) };
}
