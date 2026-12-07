# Phase 07 — Laboratory and billing operations

This phase contributes to assessments 02, 04, 07 and 12. It assumes phases 01–06 are installed, including the clinical security and encounter migration.

## Setup

Stop the API and Prisma Studio before client generation on Windows. From the repository root:

```powershell
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
npm install
npm run db:validate -w '@medicore/api'
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run db:status -w '@medicore/api'
npm run dev:api
```

All requests use `http://127.0.0.1:5100/api/v1`. Log in with `POST /auth/login`, including `Origin: http://localhost:3100`, then use the returned Bearer token. Use synthetic demo accounts already created in phase 03. Generate fresh UUIDs with `[guid]::NewGuid().ToString()`.

## Laboratory workflow

1. Create a checked-in appointment with CARE consent and start an encounter as its doctor (see phase 06).
2. Doctor: `POST /encounters/:id/lab-orders`, body `{"orderId":"<uuid>","testCode":"DEMO-A"}`. A new order is 201; an identical replay while the encounter remains open is 200.
3. Lab technician: `GET /lab/queue?page=1&limit=25`, copy the encounter ID and order ID.
4. Lab technician: `POST /encounters/:id/lab-orders/:orderId/claim` with `{}`. Expected status 200; the order is IN_PROGRESS.
5. Same technician: `POST /encounters/:id/lab-orders/:orderId/result` with body:

```json
{"resultId":"<uuid>","testCode":"DEMO-A","value":"12.345678","unit":"arb.u.","referenceLow":"10","referenceHigh":"20"}
```

The result and COMPLETED status are saved atomically. A matching retry returns 200; different data for the same order returns 409. DEMO-B uses `count`. Both test codes and all numeric examples are fictional.

6. Patient: `GET /encounters/:id/lab-orders` to read their own completed results. Doctor access requires an active care relationship and valid consent. An unrelated patient gets 404. A doctor can cancel an unclaimed order with `POST /encounters/:id/lab-orders/:orderId/cancel` and `{}`.

## Billing workflow

Obtain a synthetic patient ID from the receptionist using phase 04 patient search. Log in as the billing officer.

- `POST /invoices` with `{"invoiceId":"<uuid>","patientId":"<uuid>","amountMinor":150000}` creates a draft invoice for INR 1500.00.
- `PATCH /invoices/:id/status` with `{"expectedStatus":"DRAFT","status":"ISSUED"}` issues it.
- `PATCH /invoices/:id/status` with `{"expectedStatus":"ISSUED","status":"PAID"}` simulates payment. DRAFT or ISSUED may transition to VOID. PAID and VOID are terminal.
- `GET /invoices?page=1&limit=25` lists authorized invoices. Optional filters: `patientId`, `status`.
- `GET /invoices/:id` returns one invoice. Patients see only their own non-drafts; patients cannot modify billing state.

The amount is provided manually by a billing officer; this is not a real payment flow. No payment details should be sent.

## Verification

```powershell
npm test
npm run typecheck
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase07\test-lab-billing.ps1
```

The unit tests exercise synthetic catalog validation, precise numeric input, reference bounds, money validation and state transitions. The integration suite uses a disposable test database on port 55472 and checks authorization, consent revocation, concurrent claim/result operations, association errors, billing ownership, concurrent simulated payment, rollback and audit generation. Run earlier regression suites sequentially, not in parallel on the same port. Capture actual output under `docs/evidence/phase-07/`; no results are supplied as evidence.

See [architecture](../architecture/lab-billing.md) and [runbook](../runbooks/lab-billing.md). The frontend is still the foundation UI; phase 08 introduces role-based screens.
