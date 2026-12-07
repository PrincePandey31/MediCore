# MediCore

MediCore is a hospital operations platform built for an educational assessment. It will bring patient registration, appointment scheduling, encounters, prescriptions, lab results, billing and consent into one workspace. Only synthetic patient data is permitted.

## Current scope

Phase 1 establishes the Next.js web app, Express API and FastAPI analytics service. Each service can start independently. The web page checks the real API health endpoint; the planned clinical workspaces are not functional yet. No patient records, authentication or database are included in this phase.

## Local development (Windows)

Prerequisites: Git, Node.js 22.12 or newer, npm, Python 3.11 or newer, VS Code. Docker Desktop is needed starting in Phase 2. Use PowerShell from the repository root.

```powershell
npm install
if (!(Test-Path apps/backend/.env)) { Copy-Item apps/backend/.env.example apps/backend/.env }
if (!(Test-Path apps/frontend/.env.local)) { Copy-Item apps/frontend/.env.local.example apps/frontend/.env.local }
py -3 -m venv services/analytics/.venv
& services/analytics/.venv/Scripts/python.exe -m pip install -r services/analytics/requirements.txt
```

Do not overwrite an existing environment file; skip either copy command if the destination already exists.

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

The readiness endpoints only report process readiness. Database and Redis checks will be added when those dependencies exist.

See [architecture](docs/architecture/overview.md), [phase 1 notes](docs/assessments/phase-01.md), and [roadmap](docs/roadmap.md). This is not a clinical product or compliance certification.
