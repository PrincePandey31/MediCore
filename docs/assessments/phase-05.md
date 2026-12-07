# Phase 05 — Appointment workflow

Assessment 02 (appointment APIs) and Assessment 07 (booking, cancellation, waiting lists). The clinical lifecycle portion continues in Phase 6. Assessment 12 concurrency and privacy evidence begins here.

## Setup

Stop the API and Prisma Studio before generating the client on Windows. From the repo root:

```powershell
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
npm install
npm run db:validate -w '@medicore/api'
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run db:status -w '@medicore/api'
npm test
npm run typecheck
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase05\test-appointments.ps1
```

If existing appointments overlap for one patient or duplicate waiting-list entries exist, the new migration will fail rather than delete records. Review the runbook before retrying.

## API examples

All routes below use `/api/v1` and a Bearer access token from Phase 3 login. Obtain the patient UUID via `/auth/me` or the receptionist's patient list. Obtain the provider UUID via `/providers`. Create a future provider availability window with the Phase 4 schedule API before booking. The sample timestamps below are illustrative: choose dates in the future when testing.

| Method | Path | Purpose |
|---|---|---|
| POST | /appointments | Book or replay |
| GET | /appointments | List authorized appointments |
| GET | /appointments/:id | Read appointment |
| PATCH | /appointments/:id/reschedule | Move booked appointment |
| PATCH | /appointments/:id/status | Cancel, check in, or mark no-show |
| POST | /waiting-list | Join or replay a wait entry |
| GET | /waiting-list | List active authorized entries |

Booking body:

```json
{"bookingId":"<new UUID>","patientId":"<patient UUID>","providerId":"<staff UUID>","startsAt":"2030-01-02T09:00:00+05:30","endsAt":"2030-01-02T09:30:00+05:30"}
```

Returns 201 `{appointment, replay:false}`. Exact retry returns 200 `{appointment, replay:true}` with current state. Changed original body for the same ID returns 409.

Reschedule body:

```json
{"expectedStartsAt":"2030-01-02T09:00:00+05:30","expectedEndsAt":"2030-01-02T09:30:00+05:30","startsAt":"2030-01-02T10:00:00+05:30","endsAt":"2030-01-02T10:30:00+05:30"}
```

Cancellation: `{"status":"CANCELLED"}`. Receptionist may use CHECKED_IN or NO_SHOW in the permitted time window. A successful status or reschedule returns `{appointment}`.

Waiting list: `{"entryId":"<new UUID>","patientId":"<patient UUID>","providerId":"<staff UUID>"}`. Pass the returned entry ID as optional `waitingListId` in a new booking for the same patient and provider to fulfill it. GET lists accept `page`, `limit`, optional `patientId` and `providerId`; appointments also accept `status`. The response is `{items,page,limit,hasMore}`.

Errors use the shared API envelope: 400 for invalid input, 401 for missing/invalid session, 403 for role restrictions, 404 for absent or hidden records, 409 for schedule conflicts, stale writes and invalid transitions.

## Evidence

Run unit and isolated integration suites, then capture actual output and demonstrate booking, overlap refusal, retry, reschedule, cancellation, and cross-patient rejection using synthetic records. Do not submit an expected result as a real test run. See [evidence checklist](../evidence/phase-05/README.md).
