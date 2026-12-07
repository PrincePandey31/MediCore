"use client";
import { useState, useEffect, type FormEvent } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api, restore, signIn } from "../lib/api";
import { canOpen, roleNames, tabs, type Session } from "../lib/access";
import { Workspace } from "./workspace";

export function Portal() {
  const [session,setSession]=useState<Session>(); const [tab,setTab]=useState("");
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const [cache]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:0,gcTime:0,refetchOnWindowFocus:"always"},mutations:{retry:false}}}));
  function accept(s:Session) { cache.clear(); setSession(s); setTab(tabs(s.profile.role)[0]); setPassword(""); setMessage(""); }
  async function enter(e?:FormEvent) {
    e?.preventDefault(); if(busy)return; setBusy(true);setMessage("");
    try { accept(e ? await signIn(email,password) : await restore()); }
    catch(err) { setMessage(err instanceof Error?err.message:"Sign in failed"); }
    finally { setPassword("");setBusy(false); }
  }
  async function logout(){
    if(!session||busy)return; setBusy(true);setMessage("");
    try { await api("/auth/logout",session.token,"POST"); }
    catch { setMessage("Server logout could not be confirmed. Sign in again and revoke the session when the API is available; do not leave this browser unattended."); }
    finally { await cache.cancelQueries();cache.clear();setSession(undefined);setTab("");setBusy(false); }
  }
  async function renew(){
    if(busy)return;setBusy(true);setMessage("");
    try { const next=await restore();accept(next); }
    catch(err){cache.clear();setSession(undefined);setMessage(err instanceof Error?err.message:"Session renewal failed");}
    finally{setBusy(false);}
  }
  // Hide the clinical workspace when the access token expires. No localStorage or persistent query cache.
  useEffect(()=>{if(!session)return;const timer=window.setTimeout(()=>{cache.clear();setSession(undefined);setMessage("Access session expired. Resume the session or sign in again.");},14*60*1000);return()=>window.clearTimeout(timer);},[session,cache]);
  return <QueryClientProvider client={cache}>
    {!session ? <main className="login-shell"><section className="login-intro"><div className="brand"><span className="brand-mark" aria-hidden="true">+</span>MediCore</div><div><p className="eyebrow">HOSPITAL OPERATIONS</p><h1>Care workflows.<br/>One workspace.</h1><p>Appointments, clinical records, laboratory operations and hospital administration with role-based access.</p><div className="intro-line"/><p className="small">Training environment · synthetic data only</p></div><p className="small">MediCore / Clinical operations platform</p></section><section className="login-form"><form onSubmit={enter}><p className="eyebrow">SECURE ACCESS</p><h2>Welcome back</h2><p className="muted">Sign in with your assigned hospital account.</p><label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@medicore.example"/></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{message&&<p className="notice error" role="alert">{message}</p>}<button className="primary" disabled={busy}>{busy?"Connecting…":"Sign in"}</button><button type="button" disabled={busy} onClick={()=>enter()}>Resume existing session</button><p className="small muted">Use a synthetic demo account created in Phase 03. Never enter real patient information.</p></form></section></main> : <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark" aria-hidden="true">+</span>MediCore</div><p className="eyebrow">{roleNames[session.profile.role]} workspace</p><nav aria-label="Workspace navigation">{tabs(session.profile.role).map(t=><button key={t} aria-current={t===tab?"page":undefined} onClick={()=>setTab(t)} disabled={busy}><span aria-hidden="true">{t===tab?"●":"○"}</span>{t}</button>)}</nav><div className="sidebar-footer">Synthetic data only<br/>Training environment</div></aside><main className="main-area"><header className="topbar"><div><p className="eyebrow">MEDICORE / WORKSPACE</p><h1>{tab}</h1></div><div className="top-actions"><span className="role-chip">{roleNames[session.profile.role]}</span><button onClick={renew} disabled={busy}>Renew session</button><button onClick={logout} disabled={busy}>Sign out</button></div></header><div className="workspace-banner"><div><strong>{roleNames[session.profile.role]} access</strong><p>Live API records · permissions enforced by the server</p></div><span className="training">DEMO</span></div>{message&&<p className="notice error" role="alert">{message}</p>}{busy?<p role="status">Updating session…</p>:canOpen(session.profile.role,tab)&&<Workspace key={`${session.profile.id}:${tab}`} session={session} tab={tab}/>}</main></div>}
  </QueryClientProvider>;
}
