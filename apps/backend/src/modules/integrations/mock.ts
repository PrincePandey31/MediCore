import "dotenv/config";
import express from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { resource } from "./contracts.js";
const token = process.env.FHIR_MOCK_TOKEN;
if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new Error("Configure FHIR_MOCK_TOKEN first");
const app = express();
const store = new Map<string, unknown>();
app.use(express.json({limit:"128kb"}));
app.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store");next();});
app.get("/health",(_req,res)=>res.json({status:"healthy",sandbox:true}));
app.use("/fhir",(req,res,next)=>{
  const received = Buffer.from(req.get("Authorization") ?? ""), expected = Buffer.from(`Bearer ${token}`);
  if (received.length !== expected.length || !timingSafeEqual(received,expected)) {res.sendStatus(401);return;} next();
});
app.post("/fhir",(req,res)=>{
  const parsed=z.object({resourceType:z.literal("Bundle"),type:z.literal("collection"),entry:z.array(z.object({resource})).min(1).max(53)}).strict().safeParse(req.body);
  if(!parsed.success){res.sendStatus(400);return;}
  const keys=parsed.data.entry.map(({resource:r})=>`${r.resourceType}/${r.id}`);
  if(new Set(keys).size!==keys.length){res.sendStatus(400);return;}
  if(store.size+keys.filter(k=>!store.has(k)).length>10000){res.sendStatus(507);return;}
  parsed.data.entry.forEach(({resource:r},i)=>store.set(keys[i]!,r));
  res.json({sandbox:true,stored:keys.length});
});
app.get("/fhir/:type/:id",(req,res)=>{const item=store.get(`${req.params.type}/${req.params.id}`);if(!item){res.sendStatus(404);return;}res.json(item);});
const host = process.env.FHIR_HOST ?? "127.0.0.1";
const server = app.listen(8200, host, () => console.log("FHIR sandbox listening on port 8200"));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.close());
