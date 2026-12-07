# Test strategy

MediCore has two critical invariants: patients cannot see another patient's clinical records, and two bookings cannot occupy the same doctor at the same time. Unit tests help check input validation and policies, but the database constraints and access checks need to be tested with real PostgreSQL transactions.

## Layers

| Layer | How we exercise it |
| --- | --- |
| Backend unit | Vitest, existing validation, policy and contract checks |
| Frontend unit | Vitest and React Testing Library |
| Python | pytest, processing and authenticated analytics |
| Database/API | Prisma, Supertest, isolated Docker PostgreSQL |
| Capstone | Competing bookings, consent changes, result association, audit and Redis retries |
| Browser | Playwright against the running local synthetic demo UI/API |

The runner starts a fresh database for each integration suite because earlier tests have their own fixture assumptions. Test infrastructure uses loopback ports 55472 (PostgreSQL) and 56482 (Redis). Docker project names are unique; cleanup only targets the project created by the runner. No development volumes are removed. Avoid running multiple isolated suites concurrently, since they share these ports.

## Concurrent consent and booking

A note write and revocation are sent together. Either the authorized write commits first or revocation wins and the write is rejected. Both outcomes are valid; the test checks the persisted version and insists that every later write after revocation fails. This exercises the common patient lock without claiming exhaustive interleaving coverage. Concurrent appointment requests must produce exactly one 201 and one 409.

## Controlled failures

A BullMQ test worker uses the existing delivery function and a signed callback through the actual Express application. The first attempt throws deliberately, then the next attempt must record one durable delivery and acknowledgement. It is not the production worker entrypoint and does not contact a real provider. The outage probe stops the isolated PostgreSQL service and checks liveness, readiness and sanitized login failure. After restart it verifies readiness and retained appointment data. The probe uses a database-only readiness callback, not the production Redis readiness implementation.

## Limits

This is a synthetic training environment, not a medical or security certification. Browser coverage is role navigation and logout, not exhaustive UI workflows. FHIR denial is covered in the capstone; positive FHIR HTTP exchange remains a Phase 11 manual check. No real patient data, provider messages or payments should be used. A passing run does not establish production safety.
