# MediCore

MediCore is a hospital operations platform built for an educational assessment. It will bring patient registration, appointment scheduling, encounters, prescriptions, lab results, billing and consent into one workspace. Only synthetic patient data is permitted.

## Current scope

Phase 2 adds PostgreSQL, Redis, the clinical schema and synthetic seed records. The clinical endpoints and authentication are not implemented yet.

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
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run db:seed -w '@medicore/api'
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

Open http://localhost:3100 and use **Check API**. The API listens on http://127.0.0.1:5100 and analytics on http://127.0.0.1:8100. Analytics developer docs are at `/docs`.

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
