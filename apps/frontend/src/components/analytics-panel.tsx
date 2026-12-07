"use client";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Session } from "../lib/access";

type Report = { from:string; to:string; appointments:{total:number;statuses:Record<string,number>;scheduled_minutes:number;reserved_minutes:number;utilization_percent:number|null;wait_samples:number;wait_missing:number;mean_wait_minutes:number|null}; laboratory:{orders:number;turnaround_samples:number;without_turnaround:number;mean_turnaround_minutes:number|null};population:{registered_patients:number;new_patients:number;served_patients:number} };
const day = (offset:number) => new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
const show = (value:number|null, suffix="") => value===null ? "No data" : `${value.toLocaleString()}${suffix}`;
export function AnalyticsPanel({session}:{session:Session}) {
  const [from,setFrom]=useState(()=>day(-6)); const [to,setTo]=useState(()=>day(1));
  const [range,setRange]=useState(()=>({from:day(-6),to:day(1)}));
  const [error,setError]=useState("");
  const query=useQuery({queryKey:["operations",session.profile.id,range.from,range.to],queryFn:({signal})=>api<Report>(`/analytics/operations?from=${range.from}&to=${range.to}`,session.token,"GET",undefined,signal),enabled:session.profile.role==="ADMIN",retry:false});
  function submit(e:FormEvent) { e.preventDefault(); const days=(Date.parse(to)-Date.parse(from))/86400000; if(!Number.isInteger(days)||days<1||days>31){setError("Choose a range of 1 to 31 days.");return;} setError(""); if(from===range.from&&to===range.to) void query.refetch(); else setRange({from,to}); }
  if(session.profile.role!=="ADMIN") return null;
  const r=query.data;
  return <section className="panel"><div className="section-head"><div><h2>Operational analytics</h2><p className="muted">Synthetic hospital activity · UTC dates · no individual records</p></div></div>
    <form className="search" onSubmit={submit}><label>From (inclusive)<input type="date" value={from} onChange={e=>setFrom(e.target.value)} required/></label><label>To (exclusive)<input type="date" value={to} onChange={e=>setTo(e.target.value)} required/></label><button className="primary" disabled={query.isFetching}>Run report</button></form>
    {error&&<p role="alert" className="notice error">{error}</p>}{query.isFetching&&<p role="status">Loading report…</p>}{query.isError&&<p role="alert" className="notice error">{query.error instanceof Error?query.error.message:"Report unavailable"}</p>}
    {r&&!query.isError&&<><p className="muted">Reporting period: {r.from} to {r.to} (exclusive)</p><div className="analytics-grid">{[["Appointments",show(r.appointments.total)],["Schedule utilization",show(r.appointments.utilization_percent,"%")],["Mean wait",show(r.appointments.mean_wait_minutes," min")],["Mean lab turnaround",show(r.laboratory.mean_turnaround_minutes," min")],["Registered patients",show(r.population.registered_patients)],["New registrations",show(r.population.new_patients)],["Patients with active/completed care",show(r.population.served_patients)],["Lab orders",show(r.laboratory.orders)]].map(([label,value])=><div className="analytics-stat" key={label}><p className="muted">{label}</p><strong>{value}</strong></div>)}</div>
    <h3>Appointment status</h3><div className="analytics-bars">{Object.entries(r.appointments.statuses).map(([label,count])=><div key={label}><div className="section-head"><span>{label.replaceAll("_"," ")}</span><strong>{count}</strong></div><progress aria-label={label} max={Math.max(1,r.appointments.total)} value={count}/></div>)}</div>
    <p>Reserved {show(r.appointments.reserved_minutes," min")} of {show(r.appointments.scheduled_minutes," min")} scheduled capacity.</p><p className="muted">Wait samples: {r.appointments.wait_samples}; missing: {r.appointments.wait_missing}. Lab turnaround samples: {r.laboratory.turnaround_samples}; without a valid turnaround: {r.laboratory.without_turnaround}. Reports use current statuses for the selected cohort, not historical snapshots.</p></>}
  </section>;
}
