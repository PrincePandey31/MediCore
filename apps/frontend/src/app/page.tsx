import { ApiStatus } from "../components/api-status";

const areas = [
  ["Patient services", "Registration, appointments and consent"],
  ["Clinical care", "Encounters, diagnoses and prescriptions"],
  ["Hospital operations", "Laboratory, billing and administration"],
];
export default function Home() {
  return <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
    <header className="border-b border-slate-200 pb-8">
      <p className="text-sm font-semibold tracking-wide text-teal-800">MEDICORE / DEVELOPMENT</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Hospital operations workspace</h1>
      <p className="mt-4 max-w-2xl text-slate-600">A shared foundation for patient care and hospital administration. This environment uses synthetic data only.</p>
    </header>
    <div className="mt-8 grid gap-5 md:grid-cols-[1.4fr_1fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Phase 01</p>
        <h2 className="mt-2 text-xl font-semibold">Project foundation</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">The web application and service entry points are in place. Authentication and clinical workflows are not available in this phase.</p>
      </section>
      <ApiStatus />
    </div>
    <h2 className="mt-10 text-lg font-semibold">Planned workspaces</h2>
    <div className="mt-4 grid gap-4 sm:grid-cols-3">{areas.map(([title, detail]) => <section key={title} className="rounded-xl border border-slate-200 bg-white p-5"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm text-slate-600">{detail}</p><p className="mt-4 text-xs text-slate-500">Not implemented yet</p></section>)}</div>
  </main>;
}
