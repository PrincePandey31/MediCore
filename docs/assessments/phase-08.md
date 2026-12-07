# Phase 08 — role-based frontend (assessment 01)

## Setup

Install this phase on a clean Phase 7 branch. Stop the backend and frontend before installing dependencies. No database migration is added. Start the existing PostgreSQL/Redis containers, then run `npm run dev:api` and `npm run dev:web` in separate terminals. Open http://localhost:3100, not 127.0.0.1:3100. Use Phase 3 demo credentials. If no accounts exist, follow that phase's seed guide, not a public deployment.

## Demonstration

| Role | Workflow |
| --- | --- |
| Patient | Own appointments and records, waiting list, consent changes, non-draft invoices, demographic name update |
| Receptionist | Register/search patients, edit names, book/reschedule/cancel/check in/no-show, waiting list |
| Doctor | Assigned appointments, own availability, encounter notes, diagnoses, medication orders, lab requests, close encounter |
| Nurse | Provider and department directory; clinical write features not implemented |
| Lab technician | Claim order, submit fictional result and reference metadata |
| Billing officer | Create invoice from patient UUID, issue, simulate payment or void |
| Administrator | Department and staff creation/update, provider schedules, audit metadata |

All seven roles also have access to authenticated directories. UUIDs can be selected/copied from tables; the receptionist must supply patient IDs to the billing workflow out of band because billing cannot list demographics. For the clinical walkthrough use a future availability window, make an appointment within that window, check in during the permitted window, grant consent as the patient, then start the encounter as the assigned doctor. Copy the returned encounter UUID into Encounters. Use only fictional data and fictional lab/medication labels.

## Tests

From root:

```powershell
npm test
npm run test -w "@medicore/web"
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e -w "@medicore/web"
```

The Playwright config uses the default browser (Chromium); run `npm run test:e2e -w "@medicore/web"` while both servers are running. The anonymous smoke test does not require credentials. To run the authenticated browser check, set `MEDICORE_E2E_PASSWORD` in your local terminal environment and remove it afterward. No passwords are in the repository. The component test mocks only the HTTP boundary; it is not proof of server-side authorization. Run Phase 3 through Phase 7 isolated integration scripts for those checks. Browser evidence must come from a real local run.

## Acceptance and limits

Role-specific navigation, loading/empty/error states, responsive layouts, form validation and live API calls are included. Server-side boundaries and concurrency remain enforced by previous modules. Nurse-specific care tasks, consent history, notifications, full keyboard/accessibility audit and multi-role end-to-end testing remain outstanding. See the architecture notes. Record actual pass/fail results; do not claim production readiness or use real patient data.
