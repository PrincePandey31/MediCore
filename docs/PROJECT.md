# MediCore — hospital operations sandbox

MediCore is a full-stack educational capstone for synthetic hospital operations. It supports patient/staff registration, role-scoped appointments, consent-controlled records, encounters, synthetic prescriptions, laboratory results, invoices, FHIR sandbox exchange, notification jobs and aggregate operational analytics. No real patient data, real payments, medical recommendations or external email/SMS delivery is permitted.

## Stack and repository layout

- `apps/backend`: Express 5, TypeScript, Prisma 6, PostgreSQL, JWT sessions, Redis/BullMQ.
- `apps/frontend`: Next.js, React, TypeScript, TanStack Query, role-based portal and same-origin API bridge.
- `services/analytics`: FastAPI, Pydantic, pytest and offline CSV/JSON processing.
- `deploy`: Docker Compose, multi-stage Dockerfiles and Nginx gateway.
- `scripts`: phase-specific PowerShell checks and Linux CI scripts.
- `docs`: architecture, assessments, runbooks, API contracts and evidence instructions.

## Local development

Use Node 22.12+ (prefer the CI Node 22 major), Python 3.12, Docker Desktop, PowerShell and Git. Install locked Node dependencies (`npm ci`), configure your ignored backend `.env` using the earlier phase setup scripts, start PostgreSQL and Redis via `docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait`, then run `npm run db:generate -w @medicore/api` and `npm run db:migrate -w @medicore/api`. Create the Python virtual environment and install `services/analytics/requirements.txt` if needed. Seed synthetic accounts using the Phase 03 script. Configure analytics and integration secrets using the Phase 10 and Phase 11 scripts. Run `npm run dev:api`, `npm run dev:web`, `scripts/phase10/start-analytics.ps1`, `npm run fhir:mock -w @medicore/api`, and `npm run worker:dev -w @medicore/api` in separate terminals as needed.

| Service | Local port |
|---|---:|
| Next.js | 3100 |
| Express | 5100 |
| PostgreSQL | 5442 |
| Redis | 6382 |
| FastAPI | 8100 |
| FHIR mock | 8200 |
| Container gateway | 8180 |

The Phase 13 container stack uses its own volumes and secrets; run `scripts/phase13/setup-env.ps1`, `scripts/phase13/start.ps1`, `scripts/phase13/seed-local.ps1` and `scripts/phase13/smoke.ps1`. Never use `down -v` on a database you need to retain. The Docker stack does not automatically copy dev records.

## API documentation and verification

See [API guide](api/README.md), [route inventory](api/endpoints.md), [OpenAPI contract](api/openapi.json), [Postman collection](api/MediCore.postman_collection.json) and [service/ER diagrams](architecture/api-contracts.md). The root README is left unchanged to preserve local edits. Run the Phase 12 unified regression script and Phase 14 contract checks. Review GitHub Actions checks, dependency-scan and staging-smoke. Do not consider the release verified until all required tests and dependency scans pass; save actual evidence rather than examples.

## Remaining work

Phase 15 covers public HTTPS deployment, least-privilege infrastructure, secret management and tested backups/restores. Phase 16 covers incident drills and final assessment evidence. The local HTTP sandbox and mock integrations are not production healthcare infrastructure.
