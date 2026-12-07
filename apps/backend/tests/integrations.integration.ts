import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { deliver } from "../src/modules/integrations/delivery.js";
import { bundle } from "../src/modules/integrations/fhir.js";
const url=new URL(process.env.DATABASE_URL ?? "invalid:");
if(url.hostname!=="127.0.0.1"||url.port!=="55472"||url.pathname!=="/medicore_test")throw new Error("Isolated database required");
const db=new PrismaClient();
async function run(){
 const u=await db.user.create({data:{email:"phase11-patient@medicore.example",role:"PATIENT"}});
 const d=await db.user.create({data:{email:"phase11-doctor@medicore.example",role:"DOCTOR"}});
 const dept=await db.department.create({data:{name:"Phase11"}});
 const patient=await db.patient.create({data:{userId:u.id,medicalRecordNumber:"DEMO-PH11",givenName:"Demo",familyName:"Patient",birthDate:new Date("2000-01-01")}});
 const provider=await db.staff.create({data:{userId:d.id,departmentId:dept.id,displayName:"Demo"}});
 const start=new Date(Date.now()+3600000);
 const a=await db.appointment.create({data:{patientId:patient.id,providerId:provider.id,startsAt:start,endsAt:new Date(+start+1800000)}});
 const j=await db.notificationJob.create({data:{id:randomUUID(),appointmentId:a.id,requestedBy:u.id,channel:"EMAIL"}});
 const outcomes=await Promise.all([deliver(db,j.id),deliver(db,j.id)]);assert.deepEqual(outcomes,["DELIVERED","DELIVERED"]);
 assert.equal(await db.auditRecord.count({where:{resourceId:j.id,action:"SANDBOX_NOTIFICATION_DELIVERED"}}),1);
 const b=await db.$transaction(tx=>bundle(tx,a.id));assert.equal(b.entry.length,2);assert.ok(!JSON.stringify(b).includes(u.email));
 await db.appointment.update({where:{id:a.id},data:{status:"CANCELLED"}});
 const other=await db.notificationJob.create({data:{id:randomUUID(),appointmentId:a.id,requestedBy:u.id,channel:"SMS"}});
 assert.equal(await deliver(db,other.id),"SKIPPED");
 console.log("Phase 11 database delivery and FHIR mapping checks passed");
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());
