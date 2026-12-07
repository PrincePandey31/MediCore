# MediCore

MediCore is a hospital operations platform built for an educational assessment. It will bring patient registration, appointment scheduling, encounters, prescriptions, lab results, billing and consent into one workspace. Only synthetic patient data is permitted.

## Current scope

Phase 8 adds a live role-based web portal for the existing hospital APIs. Phase 9 adds offline synthetic clinical data processing. Live analytics endpoints and interoperability are still pending. The nurse workspace is limited to the provider and department directories until a dedicated nursing API exists.

## Local development (Windows)

Prerequisites: Git, Node.js 22.12 or newer, npm, Python 3.11 or newer, VS Code. Docker Desktop with Linux containers is required. Use PowerShell from the repository root.

```powershell
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase02\setup-env.ps1
if (!(Test-Path apps/frontend/.env.local)) { Copy-Item apps/frontend/.env.local.example apps/frontend/.env.local }
py -3 -m venv services/analytics/.venv
& services/analytics/.venv/Scripts/python.exe -m pip install -r services/analytics/requirements.txt
```

Do not overwrite an existing environment file; skip either copy command if the destination already exists.

Start the data services and apply the migration before starting the API:

```powershell
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\setup-env.ps1
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run db:seed -w '@medicore/api'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\seed-auth.ps1
```

Start each service in a separate terminal from the repository root:

```powershell
npm run dev:api
```

```powershell
npm run dev:web
```

```powershell
cd services/analytics
& ./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8100
```

Open http://localhost:3100 and sign in with a synthetic account created in Phase 3. Use localhost exactly (the configured browser origin). The web portal forwards API requests server-side, using MEDICORE_API_ORIGIN if configured; the old NEXT_PUBLIC_API_URL setting is not needed for this portal. The API listens on http://127.0.0.1:5100 and analytics on http://127.0.0.1:8100. Analytics developer docs are at `/docs`.

## Verify

```powershell
npm test
npm run typecheck
npm run build
cd services/analytics
& ./.venv/Scripts/python.exe -m pytest -q
```

The API readiness endpoint checks PostgreSQL and Redis. Run the isolated database suite from the root using `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase02\test-db.ps1`. See [Phase 2 notes](docs/assessments/phase-02.md) and [clinical ER diagram](docs/architecture/clinical-database.md).

See [architecture](docs/architecture/overview.md), [phase 1 notes](docs/assessments/phase-01.md), and [roadmap](docs/roadmap.md). This is not a clinical product or compliance certification.

See [Phase 3 setup and API checks](docs/assessments/phase-03.md) and [clinical security design](docs/architecture/clinical-security.md). Do not publish demo credentials or seed public deployments.

See [Phase 4 registry APIs](docs/assessments/phase-04.md) and [registry design](docs/architecture/patient-registry.md). Run the isolated registry suite with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase04\test-registry.ps1`.

See [Phase 5 appointment APIs](docs/assessments/phase-05.md) and [workflow design](docs/architecture/appointment-workflow.md). Run the isolated appointment suite with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase05\test-appointments.ps1`.

See [Phase 6 clinical encounter APIs](docs/assessments/phase-06.md) and [encounter design](docs/architecture/clinical-encounters.md). Run the isolated encounter suite with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase06\test-encounters.ps1`.

See [Phase 7 lab and billing APIs](docs/assessments/phase-07.md) and [lab and billing design](docs/architecture/lab-billing.md). Run the isolated suite with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase07\test-lab-billing.ps1`.

See [Phase 8 frontend guide](docs/assessments/phase-08.md) and [frontend architecture](docs/architecture/frontend.md). Run `npm run test -w "@medicore/web"` for frontend unit/component tests. Browser tests are documented in the assessment guide.

See [Phase 9 clinical processing guide](docs/assessments/phase-09.md) and [processing architecture](docs/architecture/clinical-processing.md). From the root run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase09\test-processing.ps1` for offline Python tests, sample reports and a synthetic benchmark. No database or server is needed for this check.

See [Phase 10 operational analytics](docs/assessments/phase-10.md). Run `scripts/phase10/setup-env.ps1` with PowerShell, then start FastAPI using `scripts/phase10/start-analytics.ps1` instead of the original uvicorn command. The administrator workspace includes Analytics. Reports use UTC date ranges and synthetic aggregate data only.
