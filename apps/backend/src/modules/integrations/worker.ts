import "dotenv/config";
import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { PrismaClient } from "@prisma/client";
import { queueName } from "./queue.js";
import { uuid, signature } from "./contracts.js";
import { deliver } from "./delivery.js";
const url=process.env.REDIS_URL, secret=process.env.NOTIFICATION_WEBHOOK_SECRET;
if(!url || !process.env.DATABASE_URL || !secret || !/^[a-f0-9]{64}$/.test(secret)) throw new Error("Configure integration environment first");
const db=new PrismaClient(), connection=new Redis(url,{maxRetriesPerRequest:null});
connection.on("error",()=>console.error("notification_redis_unavailable"));
const worker=new Worker(queueName,async job=>{
  const id=uuid.parse(job.data.jobId);
  const status=await deliver(db,id);
  if(status==="DELIVERED") {
    const data={jobId:id,timestamp:Math.floor(Date.now()/1000),status:"DELIVERED" as const};
    const response=await fetch(`http://127.0.0.1:${process.env.PORT ?? "5100"}/api/v1/notifications/webhook`,{method:"POST",headers:{"Content-Type":"application/json","X-MediCore-Signature":signature(secret,data)},body:JSON.stringify(data),signal:AbortSignal.timeout(3000)});
    if(!response.ok) throw new Error("Sandbox callback failed");
  }
  return {status};
},{connection,concurrency:2});
worker.on("error",()=>console.error("notification_worker_error"));
worker.on("failed",(job)=>console.error(JSON.stringify({event:"notification_attempt_failed",id:job?.id,attempts:job?.attemptsMade})));
let closing=false; async function stop(){if(closing)return;closing=true;try{await worker.close();await db.$disconnect();connection.disconnect();}catch{process.exitCode=1;}}
process.on("SIGINT",()=>void stop());process.on("SIGTERM",()=>void stop());
