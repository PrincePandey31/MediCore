# Phase 06 — Encounters, diagnoses and medication orders

This phase contributes to Assessments 02, 04, 07 and 12. It is built on Phase 5 appointment routes, Phase 3 consent and session services, and the existing clinical schema. Run with synthetic data only.

## Setup

Stop the API and Prisma Studio first. From the project root, run `npm install`, then `npm run db:validate -w '@medicore/api'`, `npm run db:generate -w '@medicore/api'`, `npm run db:migrate -w '@medicore/api'`, and `npm run db:status -w '@medicore/api'`. PostgreSQL and Redis should be running via `deploy/compose.dev.yml`. The migration adds a note version and two unique partial indexes. No real records should be imported.

## API contract

Prefix: `/api/v1`. Use `Authorization: Bearer <access token>` and JSON bodies. Login as in Phase 3 (Origin: `http://localhost:3100`). For paths with `:id`, use the appointment ID for start and encounter ID for the other eight endpoints. `:orderId` is the medication order ID.

| Method | Path | Access | Success |
|---|---|---|---|
| POST | /appointments/:id/encounter | assigned doctor, consent | 201 (200 replay) |
| GET | /encounters/:id | patient owner or active assigned doctor with consent | 200 |
| PATCH | /encounters/:id/notes | active assigned doctor, consent | 200 |
| POST | /encounters/:id/diagnoses | active assigned doctor, consent | 201 (200 replay) |
| GET | /encounters/:id/diagnoses | patient owner or active assigned doctor with consent | 200 |
| POST | /encounters/:id/medications | active assigned doctor, consent | 201 (200 replay) |
| GET | /encounters/:id/medications | patient owner or active assigned doctor with consent | 200 |
| PATCH | /encounters/:id/medications/:orderId/status | active assigned doctor, consent | 200 |
| POST | /encounters/:id/close | active assigned doctor, consent | 200 |

Start and close accept an empty body or `{}`. Start returns `{ encounter, replay }`, details return `{ encounter, appointment }`, notes and close return `{ encounter }`. The encounter includes `version`, `notes`, `openedAt`, `closedAt` and status. Diagnosis creation returns `{ diagnosis, replay }`, medication creation returns `{ order, replay }`, and medication status returns `{ order }`. Lists accept `page` (1–1000) and `limit` (1–100), return `{ items, page, limit, hasMore }`.

Example note: `{"notes":"Synthetic consultation note for workflow demonstration","expectedVersion":0}`. Use the current returned version for subsequent updates. Diagnosis: `{"diagnosisId":"<new UUID>","code":"DEMO-01","description":"Synthetic assessment label"}`. Medication: `{"orderId":"<new UUID>","medication":"Synthetic item","dose":"Demo dose","route":"Demo route","frequency":"Demo frequency"}`. These strings are fictional test data, not treatment instructions. Status change: `{"expectedStatus":"ORDERED","status":"IN_PROGRESS"}`.

401 means missing/invalid session. 403 means role not allowed. 404 hides inaccessible/missing records, including lack of consent or active care. 400 means malformed input. 409 indicates stale versions, conflicts, invalid state transitions or duplicate IDs with a changed payload. Responses use the existing safe error format.

## Manual demonstration

1. Login as receptionist, choose a patient and doctor, and use Phase 4 to create an availability window if needed. Book via Phase 5 using a future slot starting within the next 30 minutes. Check in that appointment with PATCH `/appointments/:id/status` and `{"status":"CHECKED_IN"}` before its scheduled end.
2. Login as the patient and grant CARE consent to the chosen doctor through PUT `/patients/:id/consent`. The body is `{"providerId":"<staff UUID>","scope":"CARE","status":"GRANTED"}`.
3. Login as the assigned doctor. Start the encounter, copy its ID, write notes, create a synthetic diagnosis and medication order, and move the order through allowed states. Try an invalid transition and stale note version; expect 409.
4. Login as a different patient and attempt GET on the encounter; expect 404. Login as the original patient, revoke consent, and verify the doctor can no longer read or write. Restore consent only to finish the demonstration.
5. Close as the doctor. Verify as the patient that the encounter is CLOSED and the appointment COMPLETED. Check the administrator audit endpoint for metadata, without clinical text.

## Automated verification

Run `npm test`, `npm run typecheck`, `npm run build` from root. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase06\test-encounters.ps1` separately. This starts an isolated PostgreSQL test environment, migrates it, runs Supertest checks and removes its own test volumes. Do not run other suites on port 55472 at the same time.

The unit tests cover state transitions and input shape. Integration tests exercise real database-backed session checks, consent, ownership, concurrent start and note updates, duplicate requests, active-encounter conflicts and rollback, medication states, closure, audit and child record association. Review `docs/evidence/phase-06/README.md` before recording results. Full runtime results must be produced locally; the source package does not include a fabricated test run.
