"use client";
import { AnalyticsPanel } from "./analytics-panel";
import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api, ApiError } from "../lib/api";
import { amountMinor, localInstant, type Session } from "../lib/access";

type Row = Record<string, unknown>;
type Page = { items: Row[]; hasMore?: boolean; limit: number };
type Field = { key: string; label: string; kind?: "uuid" | "date" | "datetime-local" | "password" | "email" | "textarea" | "number"; choices?: string[]; optional?: boolean; initial?: string; max?: number };
type Values = Record<string, string>;
type Operation = { title: string; path: string; method?: "POST" | "PATCH" | "PUT"; fields: Field[]; body: (v: Values) => unknown; after?: (r: Row) => void };
const field = (key: string, label: string, kind?: Field["kind"], initial?: string): Field => ({ key, label, kind, initial });
const choice = (key: string, label: string, choices: string[]): Field => ({ key, label, choices });
const uid = (key: string, label: string, initial?: string) => field(key, label, "uuid", initial);
const id = (r: Row, key = "id") => String(r[key] ?? "");
const uuid = () => crypto.randomUUID();
const pretty = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
const errorText = (e: unknown) => e instanceof Error ? e.message : "Request failed";
function Value({ value, name }: { value: unknown; name?: string }) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  if (Array.isArray(value)) return value.length ? <div className="nested">{value.map((item, i) => <div key={i}><Value value={item}/></div>)}</div> : <span className="muted">None</span>;
  if (typeof value === "object") return <dl className="details">{Object.entries(value).map(([k,v]) => <div key={k}><dt>{pretty(k)}</dt><dd><Value value={v} name={k}/></dd></div>)}</dl>;
  if (name === "status" || name === "outcome") return <span className={`status ${String(value).toLowerCase()}`}>{String(value).replaceAll("_", " ")}</span>;
  if (name === "amountMinor") return <>{new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR"}).format(Number(value)/100)}</>;
  if (name && /At$/.test(name) && typeof value === "string" && !isNaN(Date.parse(value))) return <>{new Date(value).toLocaleString()}</>;
  if (name === "birthDate" && typeof value === "string") return <>{value.slice(0,10)}</>;
  return <>{String(value)}</>;
}
function Notice({error}: {error: unknown}) { return <p className="notice error" role="alert">{errorText(error)}{error instanceof ApiError && error.status === 401 ? " — use Renew session or sign in again." : ""}</p>; }
function Form({ op, session, close, complete }: {op: Operation; session: Session; close: () => void; complete: () => void}) {
  const [values, setValues] = useState<Values>(() => Object.fromEntries(op.fields.map(f => [f.key, f.initial ?? f.choices?.[0] ?? ""])));
  const [busy,setBusy] = useState(false); const [error,setError] = useState<unknown>();
  const cache = useQueryClient();
  // Retain generated IDs for an exact retry after a lost response. Changing input creates a new request.
  const [prepared,setPrepared] = useState<{ signature: string; body: unknown }>();
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError(undefined);
    try {
      const clean: Values = {};
      for (const f of op.fields) {
        const val = f.kind === "password" ? values[f.key] : values[f.key].trim();
        if (f.optional && !val) continue;
        const schema = f.kind === "uuid" ? z.string().uuid() : f.kind === "email" ? z.string().email() : z.string().min(1).max(f.max ?? 10000);
        if (!schema.safeParse(val).success || (f.choices && !f.choices.includes(val))) throw new Error(`Check ${f.label}.`);
        clean[f.key] = val;
      }
      const signature = JSON.stringify(clean);
      const body = prepared?.signature === signature ? prepared.body : op.body(clean);
      setPrepared({ signature, body });
      const result = await api<Row>(op.path, session.token, op.method ?? "POST", body);
      await cache.invalidateQueries(); op.after?.(result); complete();
    } catch(e) { setError(e); } finally { setBusy(false); }
  }
  return <form className="panel form" onSubmit={submit}><div className="section-head"><h3>{op.title}</h3><button type="button" className="quiet" onClick={close} disabled={busy}>Close</button></div>
    {!op.fields.length && <p className="muted">Confirm this workflow change. The server will check the current state and your permissions.</p>}
    <div className="form-grid">{op.fields.map(f => <label key={f.key}>{f.label}{f.optional && " (optional)"}{f.choices ? <select value={values[f.key]} onChange={e=>setValues(v=>({...v,[f.key]:e.target.value}))}>{f.choices.map(c=><option key={c}>{c}</option>)}</select> : f.kind === "textarea" ? <textarea rows={4} required={!f.optional} value={values[f.key]} maxLength={f.max ?? 10000} onChange={e=>setValues(v=>({...v,[f.key]:e.target.value}))}/> : <input required={!f.optional} type={f.kind === "uuid" ? "text" : f.kind ?? "text"} autoComplete={f.kind === "password" ? "new-password" : "off"} maxLength={f.max ?? 10000} value={values[f.key]} onChange={e=>setValues(v=>({...v,[f.key]:e.target.value}))}/>}</label>)}</div>
    {error !== undefined && <Notice error={error}/>}<button className="primary" disabled={busy}>{busy ? "Saving…" : "Confirm and save"}</button>
  </form>;
}
function Table({session, path, title, columns, actions, search=false}: {session:Session;path:string;title:string;columns:string[];actions?:(r:Row)=>ReactNode;search?:boolean}) {
  const [page,setPage]=useState(1); const [draft,setDraft]=useState(""); const [filter,setFilter]=useState("");
  const query = useQuery({queryKey:[session.profile.id,path,page,filter],queryFn:({signal})=>api<Page>(`${path}${path.includes("?")?"&":"?"}page=${page}&limit=15${filter?`&q=${encodeURIComponent(filter)}`:""}`,session.token,"GET",undefined,signal)});
  return <section className="panel"><div className="section-head"><div><h2>{title}</h2><p className="muted">Live hospital records · page {page}</p></div><button className="quiet" onClick={()=>query.refetch()} disabled={query.isFetching}>Refresh</button></div>
    {search && <form className="search" onSubmit={e=>{e.preventDefault();setPage(1);setFilter(draft.trim());}}><input aria-label={`Search ${title}`} placeholder="Search records" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={100}/><button>Search</button></form>}
    {query.isPending ? <p role="status">Loading records…</p> : query.isError ? <Notice error={query.error}/> : !query.data.items.length ? <p className="empty">No records on this page.</p> : <div className="table-scroll"><table><thead><tr>{columns.map(c=><th key={c} scope="col">{pretty(c)}</th>)}{actions&&<th scope="col">Actions</th>}</tr></thead><tbody>{query.data.items.map((r,i)=><tr key={id(r)||i}>{columns.map(c=><td key={c}><Value value={r[c]} name={c}/></td>)}{actions&&<td><div className="actions">{actions(r)}</div></td>}</tr>)}</tbody></table></div>}
    <div className="pagination"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page}</span><button disabled={query.isError || !(query.data?.hasMore ?? query.data?.items.length===15) || page>=1000} onClick={()=>setPage(p=>p+1)}>Next</button></div>
  </section>;
}
function Detail({session,path,title,children}: {session:Session;path:string;title:string;children?:(r:Row)=>ReactNode}) {
  const q=useQuery({queryKey:[session.profile.id,path],queryFn:({signal})=>api<Row>(path,session.token,"GET",undefined,signal)});
  return <section className="panel"><div className="section-head"><h2>{title}</h2><button onClick={()=>q.refetch()} disabled={q.isFetching}>Refresh</button></div>{q.isPending?<p role="status">Loading…</p>:q.isError?<Notice error={q.error}/>:<><Value value={q.data}/>{children?.(q.data)}</>}</section>;
}
export function Workspace({session,tab}: {session:Session;tab:string}) {
  const p=session.profile, role=p.role; const [op,setOp]=useState<Operation>(); const [target,setTarget]=useState(""); const [draft,setDraft]=useState("");
  const [saved,setSaved]=useState(false); const [formNumber,setFormNumber]=useState(0);
  const open=(o:Operation)=>{setSaved(false);setFormNumber(n=>n+1);setOp(o);window.scrollTo({top:0,behavior:"smooth"});};
  const act=(title:string,path:string,body:unknown,method:Operation["method"]="POST",after?:Operation["after"])=>open({title,path,method,fields:[],body:()=>body,after});
  const button=(label:string,fn:()=>void)=><button type="button" onClick={fn}>{label}</button>;
  const personFields=[field("givenName","Given name"),field("familyName","Family name")];
  const selectTarget=(label:string)=><form className="panel search" onSubmit={e=>{e.preventDefault();if(z.string().uuid().safeParse(draft.trim()).success){setTarget(draft.trim());setOp(undefined);}else{e.currentTarget.querySelector("input")?.setCustomValidity("Enter a valid UUID.");e.currentTarget.reportValidity();}}}><label>{label}<input required value={draft} onChange={e=>{e.target.setCustomValidity("");setDraft(e.target.value);}} placeholder="Record UUID" pattern="[0-9a-fA-F-]{36}"/></label><button>Open record</button></form>;
  const table=(path:string,title:string,columns:string[],actions?:(r:Row)=>ReactNode,search=false)=><Table key={path} {...{session,path,title,columns,actions,search}}/>;
  const times=[field("startsAt","Start (local time)","datetime-local"),field("endsAt","End (local time)","datetime-local")];
  const slot=(v:Values)=>{const startsAt=localInstant(v.startsAt),endsAt=localInstant(v.endsAt);if(endsAt<=startsAt)throw new Error("End must follow start.");return {startsAt,endsAt};};
  const patientFields=p.patientId?[]:[uid("patientId","Patient ID")];
  const booking=(waiting?:Row)=>open({title:"Book appointment",path:"/appointments",fields:[...(waiting?[]:patientFields),...(waiting?[]:[uid("providerId","Provider ID")]),...times],body:v=>({bookingId:uuid(),patientId:waiting?id(waiting,"patientId"):p.patientId??v.patientId,providerId:waiting?id(waiting,"providerId"):v.providerId,...slot(v),...(waiting?{waitingListId:id(waiting)}:{})})});
  const encounterPath=`/encounters/${target}`;
  let content:ReactNode;
  switch(tab){
    case "Patients": content=<>{button("Register patient",()=>open({title:"Register synthetic patient",path:"/patients",fields:[...personFields,field("birthDate","Date of birth","date"),{...field("email","Account email","email"),optional:true},{...field("password","Account password (12+ characters)","password"),optional:true}],body:v=>{if(!!v.email!==!!v.password||v.password&&v.password.length<12)throw new Error("Supply both account fields and a password of at least 12 characters, or leave both blank.");return {registrationId:uuid(),givenName:v.givenName,familyName:v.familyName,birthDate:v.birthDate,...(v.email?{account:{email:v.email,password:v.password}}:{})};}}))}{table("/patients","Patient registry",["medicalRecordNumber","givenName","familyName","birthDate","id"],r=>button("Edit name",()=>open({title:"Update patient name",path:`/patients/${id(r)}`,method:"PATCH",fields:personFields.map(f=>({...f,initial:id(r,f.key)})),body:v=>v})),true)}</>;break;
    case "My profile": content=p.patientId?<Detail session={session} path={`/patients/${p.patientId}`} title="Your demographic profile" children={r=>button("Edit name",()=>open({title:"Update your name",path:`/patients/${p.patientId}`,method:"PATCH",fields:personFields.map(f=>({...f,initial:id(r.patient as Row,f.key)})),body:v=>v}))}/>:<p>No linked patient profile.</p>;break;
    case "Departments": content=<>{role==="ADMIN"&&button("Create department",()=>open({title:"Create department",path:"/departments",fields:[field("name","Department name")],body:v=>v}))}{table("/departments","Departments",["name","id"],role==="ADMIN"?r=>button("Rename",()=>open({title:"Rename department",path:`/departments/${id(r)}`,method:"PATCH",fields:[field("name","Department name",undefined,id(r,"name"))],body:v=>v})):undefined,true)}</>;break;
    case "Staff": content=<>{button("Create staff account",()=>open({title:"Create staff account",path:"/staff",fields:[field("displayName","Display name"),uid("departmentId","Department ID"),choice("role","Role",["DOCTOR","NURSE","RECEPTIONIST","LAB_TECHNICIAN","BILLING_OFFICER"]),field("timezone","IANA timezone",undefined,"Asia/Kolkata"),field("email","Email","email"),field("password","Password (12+ characters)","password")],body:v=>{if(v.password.length<12)throw new Error("Use at least 12 characters.");return {displayName:v.displayName,departmentId:v.departmentId,role:v.role,timezone:v.timezone,account:{email:v.email,password:v.password}};}}))}{table("/staff","Staff directory",["displayName","department","user","timezone","id"],r=>button("Edit",()=>open({title:"Update staff profile",path:`/staff/${id(r)}`,method:"PATCH",fields:[field("displayName","Display name",undefined,id(r,"displayName")),uid("departmentId","Department ID",id(r,"departmentId")),field("timezone","Timezone",undefined,id(r,"timezone"))],body:v=>v})),true)}</>;break;
    case "Providers": content=<>{table("/providers","Provider directory",["displayName","department","timezone","id"],r=><>{button("View availability",()=>setTarget(id(r)))}{(role==="ADMIN"||p.staffId===id(r)&&role==="DOCTOR")&&button("Add schedule",()=>open({title:"Add availability",path:`/providers/${id(r)}/schedules`,fields:times,body:slot}))}</>,true)}{target&&<Schedules session={session} provider={target}/>}</>;break;
    case "Appointments": content=<>{role!=="DOCTOR"&&button("Book appointment",()=>booking())}{table("/appointments","Appointments",["patientId","providerId","startsAt","endsAt","status","id"],r=><>{role!=="DOCTOR"&&r.status==="BOOKED"&&<>{button("Reschedule",()=>open({title:"Reschedule appointment",path:`/appointments/${id(r)}/reschedule`,method:"PATCH",fields:times,body:v=>({...slot(v),expectedStartsAt:r.startsAt,expectedEndsAt:r.endsAt})}))}{button("Cancel",()=>act("Cancel appointment",`/appointments/${id(r)}/status`,{status:"CANCELLED"},"PATCH"))}{role==="RECEPTIONIST"&&<>{button("Check in",()=>act("Check in patient",`/appointments/${id(r)}/status`,{status:"CHECKED_IN"},"PATCH"))}{button("No show",()=>act("Mark no show",`/appointments/${id(r)}/status`,{status:"NO_SHOW"},"PATCH"))}</>}</>}{role==="DOCTOR"&&["CHECKED_IN","IN_PROGRESS"].includes(id(r,"status"))&&button("Open encounter",()=>act("Start or reopen view of active encounter",`/appointments/${id(r)}/encounter`,{},"POST",result=>setTarget(id(result.encounter as Row))))}</>)}{target&&role==="DOCTOR"&&<p className="notice">Encounter ID: {target}. Copy this ID and open it in Encounters.</p>}</>;break;
    case "Waiting list": content=<>{role!=="DOCTOR"&&button("Join waiting list",()=>open({title:"Join waiting list",path:"/waiting-list",fields:[...patientFields,uid("providerId","Provider ID")],body:v=>({entryId:uuid(),patientId:p.patientId??v.patientId,providerId:v.providerId})}))}{table("/waiting-list","Active waiting list",["patientId","providerId","requestedAt","id"],role!=="DOCTOR"?r=>button("Book from entry",()=>booking(r)):undefined)}</>;break;
    case "Consent": content=<>{p.patientId&&button("Change consent",()=>open({title:"Grant or revoke consent",path:`/patients/${p.patientId}/consent`,method:"PUT",fields:[uid("providerId","Provider ID"),choice("scope","Consent scope",["CARE","RECORD_EXCHANGE"]),choice("status","Consent decision",["GRANTED","REVOKED"])],body:v=>v}))}<section className="panel"><h2>Your decision matters</h2><p>Choose a provider from the directory. The API checks ownership and records every consent change. The current backend has no consent-list endpoint; this screen does not invent consent history.</p></section></>;break;
    case "My records": content=<>{p.patientId&&<Detail session={session} path={`/patients/${p.patientId}/record`} title="Your clinical summary"/>}{selectTarget("Encounter ID from clinical summary")}{target&&<><Detail session={session} path={encounterPath} title="Encounter"/>{table(`${encounterPath}/diagnoses`,"Diagnoses",["code","description","createdAt"])}{table(`${encounterPath}/medications`,"Medication orders",["medication","dose","route","frequency","status"])}{table(`${encounterPath}/lab-orders`,"Laboratory results",["testCode","status","labResult"])}</>}</>;break;
    case "Encounters": content=<>{selectTarget("Encounter ID (from appointment)")}{target&&<><Detail session={session} path={encounterPath} title="Clinical encounter" children={r=>{const e=r.encounter as Row;return e.status==="OPEN"?<div className="actions">{button("Edit notes",()=>open({title:"Update clinical notes",path:`${encounterPath}/notes`,method:"PATCH",fields:[field("notes","Synthetic notes","textarea",String(e.notes??""))],body:v=>({notes:v.notes,expectedVersion:e.version})}))}{button("Add diagnosis",()=>open({title:"Record synthetic diagnosis",path:`${encounterPath}/diagnoses`,fields:[field("code","Code"),field("description","Description")],body:v=>({diagnosisId:uuid(),...v})}))}{button("Add medication",()=>open({title:"Record synthetic medication",path:`${encounterPath}/medications`,fields:[field("medication","Medication"),field("dose","Dose"),field("route","Route"),field("frequency","Frequency")],body:v=>({orderId:uuid(),...v})}))}{button("Order laboratory test",()=>open({title:"Create laboratory order",path:`${encounterPath}/lab-orders`,fields:[choice("testCode","Synthetic test",["DEMO-A","DEMO-B"])],body:v=>({orderId:uuid(),...v})}))}{button("Close encounter",()=>act("Close encounter",`${encounterPath}/close`,{}))}</div>:null;}}/>{table(`${encounterPath}/diagnoses`,"Diagnoses",["code","description","createdAt"])}{table(`${encounterPath}/medications`,"Medication orders",["medication","dose","frequency","status"],r=>["ORDERED","IN_PROGRESS"].includes(id(r,"status"))&&button("Change status",()=>open({title:"Change medication status",path:`${encounterPath}/medications/${id(r)}/status`,method:"PATCH",fields:[choice("status","New status",r.status==="ORDERED"?["IN_PROGRESS","CANCELLED"]:["COMPLETED","CANCELLED"])],body:v=>({expectedStatus:r.status,status:v.status})})))}{table(`${encounterPath}/lab-orders`,"Laboratory orders",["testCode","status","labResult"],r=>r.status==="ORDERED"&&button("Cancel order",()=>act("Cancel lab order",`${encounterPath}/lab-orders/${id(r)}/cancel`,{})))}</>}</>;break;
    case "Lab queue": content=table("/lab/queue","Laboratory work queue",["testCode","status","encounterId","id","createdAt"],r=>r.status==="ORDERED"?button("Claim",()=>act("Claim laboratory order",`/encounters/${id(r,"encounterId")}/lab-orders/${id(r)}/claim`,{})):r.assignedLabStaffId===p.staffId&&button("Submit result",()=>open({title:"Submit synthetic result",path:`/encounters/${id(r,"encounterId")}/lab-orders/${id(r)}/result`,fields:[field("value","Decimal result"),{...field("referenceLow","Reference low"),optional:true},{...field("referenceHigh","Reference high"),optional:true}],body:v=>({resultId:uuid(),testCode:r.testCode,unit:r.testCode==="DEMO-A"?"arb.u.":"count",...v})})));break;
    case "Invoices": content=<>{role==="BILLING_OFFICER"&&button("Create invoice",()=>open({title:"Create synthetic invoice",path:"/invoices",fields:[uid("patientId","Patient ID"),field("amount","Amount in INR")],body:v=>({invoiceId:uuid(),patientId:v.patientId,amountMinor:amountMinor(v.amount)})}))}{table("/invoices","Invoices",["invoiceNumber","patientId","amountMinor","status","createdAt"],role==="BILLING_OFFICER"?r=>["DRAFT","ISSUED"].includes(id(r,"status"))&&button("Change status",()=>open({title:"Update simulated invoice status",path:`/invoices/${id(r)}/status`,method:"PATCH",fields:[choice("status","New status",r.status==="DRAFT"?["ISSUED","VOID"]:["PAID","VOID"])],body:v=>({expectedStatus:r.status,status:v.status})})):undefined)}</>;break;
    case "Analytics": content=role === "ADMIN" ? <AnalyticsPanel session={session}/> : null;break;
    case "Audit log": content=table("/audit","Access audit",["action","outcome","resourceType","actorId","requestId","occurredAt"]);break;
    default: content=<p>Choose a workspace.</p>;
  }
  return <div className="workspace-content">{op&&<Form key={formNumber} op={op} session={session} close={()=>{setOp(undefined);}} complete={()=>{setOp(undefined);setSaved(true);}}/>}{saved&&<p role="status">Saved.</p>}{content}</div>;
}
function Schedules({session,provider}:{session:Session;provider:string}) {
  const [range,setRange]=useState(()=>({from:new Date().toISOString(),to:new Date(Date.now()+7*86400000).toISOString()}));
  return <><div className="actions"><button onClick={()=>setRange({from:new Date().toISOString(),to:new Date(Date.now()+7*86400000).toISOString()})}>Next 7 days</button><button onClick={()=>setRange({from:new Date().toISOString(),to:new Date(Date.now()+30*86400000).toISOString()})}>Next 30 days</button></div><Table key={`${provider}${range.to}`} session={session} path={`/providers/${provider}/schedules?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`} title="Availability windows" columns={["startsAt","endsAt","id"]}/></>;
}
