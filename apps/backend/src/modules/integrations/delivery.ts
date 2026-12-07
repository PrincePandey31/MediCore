import type { PrismaClient } from "@prisma/client";
import { audit } from "../security/session.js";
// The durable receipt is the simulated delivery. There is no external email or SMS side effect.
export async function deliver(db: PrismaClient,id:string) {
 return db.$transaction(async tx=>{
  const job=await tx.notificationJob.findUniqueOrThrow({where:{id}});
  await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${job.appointmentId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "NotificationJob" WHERE id = ${id}::uuid FOR UPDATE`;
  const current=await tx.notificationJob.findUniqueOrThrow({where:{id}});
  if(current.status!=="PENDING")return current.status;
  const appointment=await tx.appointment.findUniqueOrThrow({where:{id:job.appointmentId}});
  const status=appointment.status==="BOOKED" && appointment.startsAt>new Date()?"DELIVERED":"SKIPPED";
  await tx.notificationJob.update({where:{id},data:{status,deliveredAt:status==="DELIVERED"?new Date():null}});
  await audit(tx,id,"SANDBOX_NOTIFICATION_"+status,"ALLOWED",job.requestedBy,appointment.patientId,"NotificationJob",id);
  return status;
 });
}
