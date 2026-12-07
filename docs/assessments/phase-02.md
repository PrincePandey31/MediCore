# Phase 02 — Clinical relational database (Assessment 03)

The database models patient and staff accounts, departments, provider availability, appointments and waiting lists, encounters, diagnoses, medication orders, lab orders/results, invoices, consent and audit records. The schema is designed for synthetic records only. No public clinical endpoints are introduced before authentication is implemented.

## Run and verify

From the repository root, start Docker Desktop, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase02\setup-env.ps1
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
npm install
npm run db:validate -w '@medicore/api'
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run db:seed -w '@medicore/api'
npm run db:status -w '@medicore/api'
npm test
npm run typecheck
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase02\test-db.ps1
```

Run the API using `npm run dev:api`. `/health` reports process liveness. `/ready` should return 200 only when both PostgreSQL and Redis respond. Restart the API after changes to environment configuration. A stopped Redis container should cause `/ready` to return 503; restart it after verifying failure behavior.

## Evidence to collect

Save the actual migration status, successful test output and readiness responses in `docs/evidence/phase-02/`. Include a screenshot of the ER diagram or Prisma Studio if useful. Do not write PASS until the commands actually succeed. The integration test uses a new Compose project, a dedicated test port and a disposable volume, and restores the previous shell environment.

## Limits

The database constraints provide structural integrity, not record-level authorization, complete workflow validation, an append-only audit log, or healthcare compliance. Those are later phases. Seed accounts are disabled and have no passwords. Do not use real patient data. The package does not contain captured test results from your machine.
