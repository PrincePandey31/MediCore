MediCore — Hospital Management System
MediCore is a full-stack hospital management project that I developed as a technical capstone. My aim was to build a single application where patients and hospital staff can manage appointments, clinical workflows, laboratory results, billing and hospital operations without giving every user access to the same data.

I built the project in 16 phases, starting with the database and backend foundation and gradually adding authentication, clinical workflows, the frontend, analytics, integrations, testing and deployment. I wanted to understand how different parts of a real application work together, not just build a frontend with static data.
MediCore is an educational project. It uses synthetic patient records, fictional laboratory data, simulated payments and mock external integrations. It is not intended for actual medical care or production hospital use.

Project links
- GitHub: PrincePandey31/MediCore
- Assessment demo: MediCore application (temporary HTTPS tunnel; availability depends on the host and tunnel being online).
- API specification: [OpenAPI JSON](docs/api/openapi.json)
- Postman: [MediCore collection](docs/api/MediCore.postman_collection.json)
Main features
Module	What it does
Authentication	JWT access tokens, refresh token rotation, session revocation and role-based access
Patient registry	Patient registration, profile updates and patient search
Staff management	Departments, staff accounts and doctor availability
Appointments	Booking, rescheduling, cancellation, check-in and waiting lists
Clinical records	Encounters, notes, synthetic diagnoses and medication orders
Consent	Patient-controlled CARE and RECORD_EXCHANGE permissions
Laboratory	Test orders, technician assignment, result submission and duplicate prevention
Billing	Invoice creation, issuance, simulated payment and patient billing history
Analytics	Appointment utilization, waiting time, laboratory turnaround and patient counts
Interoperability	Consent-controlled exchange of selected FHIR-style resources with a local sandbox
Notifications	Redis/BullMQ jobs, simulated email/SMS, retries and signed callbacks
Audit	Metadata about sensitive operations and access decisions
Deployment	Docker Compose, Nginx, GitHub Actions, HTTPS demo and backup/restore scripts


Technology stack
Layer	Technologies
Frontend	Next.js, React, TypeScript, Tailwind CSS, TanStack Query
Backend	Node.js, Express.js, TypeScript, Zod
Database	PostgreSQL, Prisma ORM
Authentication	JWT, scrypt password hashing, HttpOnly refresh cookies
Queue	Redis, BullMQ
Python service	Python, FastAPI, Pydantic
Testing	Vitest, Supertest, React Testing Library, Playwright, pytest, HTTPX
Infrastructure	Docker, Docker Compose, Nginx
CI/CD	GitHub Actions
API tools	OpenAPI 3.0.3, Swagger UI, Postman
Version control	Git and GitHub


Dependency versions are maintained in the package manifests and lockfile rather than duplicated here. The project uses Prisma 6 and has received dependency security updates during development.
System architecture
The project follows a modular architecture. Express handles authentication, permissions and business logic. PostgreSQL is the primary database. The Python service handles aggregate operational calculations, and Redis supports background jobs. The browser communicates with the backend through the Next.js same-origin API bridge.
```mermaid
flowchart TD
    U[Patient / Hospital staff] --> G[Nginx gateway - Docker deployment]
    G --> W[Next.js frontend]
    W -->|Same-origin API bridge| A[Express REST API]
    A --> P[(PostgreSQL / Prisma)]
    A --> R[(Redis / BullMQ)]
    A -->|Aggregate data and service token| F[FastAPI analytics]
    A -->|Consent-controlled exchange| H[Local FHIR sandbox]
    R --> B[Notification worker]
    B --> P
    B -->|Signed acknowledgement| A
```
I kept clinical record access and business rules on the backend instead of relying on frontend navigation for security. In the containerized setup, only the gateway is published to the host. PostgreSQL, Redis, analytics, FHIR and the worker communicate over the Docker network.
User roles and demo accounts
The application has seven user roles and eight seeded demonstration accounts.
Role	Demo email	Main access
Administrator	admin@medicore.example	Staff, departments, schedules, audit metadata and aggregate analytics
Doctor	doctor@medicore.example	Assigned appointments and consent-authorized clinical encounters
Receptionist	receptionist@medicore.example	Patient registry, appointments and waiting list
Nurse	nurse@medicore.example	Provider and department directories under the current policy
Patient 1	patient1@medicore.example	Own appointments, clinical records, consent and non-draft invoices
Patient 2	patient2@medicore.example	Own records; also useful for privacy testing
Lab technician	lab@medicore.example	Laboratory queue, claiming orders and submitting assigned results
Billing officer	billing@medicore.example	Invoices and simulated payment status


For a local installation, the seed script asks for a password and assigns it to the synthetic demo accounts. The assessment demo password is shared privately with the evaluator, not committed to this repository. These accounts are not a production identity system. The administrator does not have unrestricted access to clinical records.
Hospital workflow
A typical demonstration follows this sequence:
1. The administrator creates a department, staff accounts and provider availability.
2. The receptionist registers a synthetic patient and books an appointment.
3. The patient grants CARE consent to the assigned doctor.
4. The receptionist checks in the patient within the permitted time window.
5. The doctor starts an encounter, adds synthetic notes, diagnoses and medication orders, and requests a laboratory test.
6. A laboratory technician claims the order and records a fictional result.
7. The doctor reviews the result while authorized and closes the encounter.
8. The billing officer creates and issues an invoice, then records a simulated payment.
9. The patient reviews their own records and invoice history.
10. The administrator reviews audit metadata and aggregate reports.
The FHIR exchange and notification features can be demonstrated separately using eligible appointments. RECORD_EXCHANGE consent is separate from CARE consent.
Workflow integrity
- Appointment booking uses database constraints to prevent overlapping active bookings. Competing requests must not both succeed.
- Clinical note updates use version checks and transactions. Consent changes and protected writes use shared patient locking to avoid authorization races.
- A laboratory result must belong to the correct order and encounter. Only the assigned technician can submit it, and the unique result constraint prevents duplicate results.
- Invoice amounts are stored as integer minor units (paise), rather than floating-point rupees. Invoices follow guarded DRAFT, ISSUED, PAID and VOID transitions. No money is actually transferred.
- Notification jobs use identifiers, retries and durable delivery receipts. Email and SMS are simulated.
Database design
The clinical schema contains 18 models and seven migration directories in the supplied implementation. The main relationships are:
```mermaid
erDiagram
    USER ||--o| PATIENT : account
    USER ||--o| STAFF : account
    USER ||--o{ AUTH_SESSION : owns
    AUTH_SESSION ||--o{ USED_REFRESH_TOKEN : rotates
    DEPARTMENT ||--o{ STAFF : contains
    STAFF ||--o{ PROVIDER_SCHEDULE : offers
    PATIENT ||--o{ APPOINTMENT : books
    STAFF ||--o{ APPOINTMENT : assigned
    PATIENT ||--o{ WAITING_LIST_ENTRY : joins
    STAFF ||--o{ WAITING_LIST_ENTRY : requested
    APPOINTMENT ||--o| ENCOUNTER : opens
    ENCOUNTER ||--o{ DIAGNOSIS : contains
    ENCOUNTER ||--o{ MEDICATION_ORDER : contains
    ENCOUNTER ||--o{ LAB_ORDER : requests
    STAFF o|--o{ LAB_ORDER : claims
    LAB_ORDER ||--o| LAB_RESULT : produces
    PATIENT ||--o{ INVOICE : receives
    PATIENT ||--o{ CONSENT : grants
    STAFF ||--o{ CONSENT : receives
    USER o|--o{ AUDIT_RECORD : acts
    PATIENT o|--o{ AUDIT_RECORD : concerns
    APPOINTMENT ||--o{ NOTIFICATION_JOB : triggers
    USER ||--o{ NOTIFICATION_JOB : requests
```
This is a logical overview. The Prisma schema and migration SQL contain the actual fields, indexes, foreign keys and exclusion constraints.
- [Prisma schema](apps/backend/prisma/schema.prisma)
- Database migrations
- [Database architecture](docs/architecture/clinical-database.md)
Project structure
MediCore/
├── apps/
│   ├── backend/
│   │   ├── prisma/              # Schema, migrations and seed files
│   │   ├── src/                 # Express API, modules and middleware
│   │   └── tests/               # Unit and integration tests
│   └── frontend/
│       ├── src/app/             # Next.js pages and API bridge
│       ├── src/components/      # Portal and dashboard components
│       ├── src/lib/             # API client and navigation policies
│       ├── tests/               # Component and unit tests
│       └── e2e/                 # Playwright tests
├── services/
│   └── analytics/
│       ├── app/                 # FastAPI and data processing
│       ├── samples/             # Synthetic datasets and report examples
│       ├── benchmarks/          # Processing and report benchmarks
│       └── tests/               # Python tests
├── deploy/                      # Dockerfiles, Compose and Nginx
├── scripts/                     # Phase 01–16 setup and verification
├── docs/
│   ├── architecture/
│   ├── assessments/
│   ├── api/
│   ├── runbooks/
│   ├── incidents/
│   ├── evidence/
│   └── submission/
├── .github/workflows/           # CI and release workflows
├── package.json
└── README.md
Getting started
Prerequisites
- Git and VS Code
- Node.js 22.12 or newer (Node 22 is the CI baseline)
- npm
- Python 3.12 recommended
- Docker Desktop with Linux containers enabled
- PowerShell on Windows
Clone the repository and open it in VS Code. Use a branch containing all the required phases if the final pull requests have not yet been merged.
git clone https://github.com/PrincePandey31/MediCore.git
cd MediCore
code .
Option A: Run with Docker (recommended for the complete demo)
From the repository root, install the locked dependencies if needed and generate the local container secrets. A committed, compatible package-lock.json is required for the Docker builds.
npm ci
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase13\setup-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase13\start.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase13\seed-local.ps1
Open http://localhost:8180. Sign in using a demo email and the password entered during seeding. Docker runs the API, frontend, analytics, FHIR mock, notification worker, gateway and data services. A one-shot migration container applies the database migrations before the dependent services start.

Check the stack:
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase13\smoke.ps1
curl.exe http://localhost:8180/health
curl.exe http://localhost:8180/ready
To stop the local container stack without removing its database volumes:
docker compose -p medicore-container --env-file deploy/.env.container -f deploy/compose.container.yml down
Option B: Run the services locally for development
Install dependencies and initialize the environment files. The setup scripts preserve existing valid secrets. Do not overwrite your existing .env files.
npm ci
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase02\setup-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\setup-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\setup-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase11\setup-env.ps1
if (!(Test-Path apps/frontend/.env.local)) {
    Copy-Item apps/frontend/.env.local.example apps/frontend/.env.local
}
Start PostgreSQL and Redis, then generate Prisma Client and apply the existing migrations:
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
npm run db:validate -w '@medicore/api'
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\seed-auth.ps1
Set up the Python environment:
if (!(Test-Path services/analytics/.venv/Scripts/python.exe)) {
    py -3.12 -m venv services/analytics/.venv
}
& .\services\analytics\.venv\Scripts\python.exe -m pip install -r services/analytics/requirements.txt
Run the following commands in separate terminals from the repository root:
# Terminal 1: Backend
npm run dev:api
# Terminal 2: Frontend
npm run dev:web
# Terminal 3: Analytics
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\start-analytics.ps1
# Terminal 4: FHIR sandbox
npm run fhir:mock -w '@medicore/api'
# Terminal 5: Notification worker
npm run worker:dev -w '@medicore/api'
Open http://localhost:3100. Use localhost for the browser rather than 127.0.0.1 because the configured origin must match exactly.
Local service ports
Service	Address or port
Frontend	http://localhost:3100
Express API	http://127.0.0.1:5100
PostgreSQL development	127.0.0.1:5442
Redis development	127.0.0.1:6382
FastAPI	http://127.0.0.1:8100
FHIR mock	http://127.0.0.1:8200
Local Docker gateway	http://localhost:8180
Separate public demo gateway	http://localhost:8181
Isolated test PostgreSQL / Redis	55472 / 56482


Environment configuration
Use the supplied example files and setup scripts. Important backend variables are DATABASE_URL, REDIS_URL, WEB_ORIGIN, JWT_SECRET, ANALYTICS_ORIGIN, ANALYTICS_SERVICE_TOKEN, FHIR_MOCK_TOKEN and NOTIFICATION_WEBHOOK_SECRET. Container and demo environments are separate and use their own generated credentials.

Never commit real .env files, passwords, access tokens, database dumps or sensitive evidence. The development, test, local Docker and public demo databases are separate; they are not automatically synchronized. Do not run docker compose down -v on a database you want to keep.
REST API and documentation
The backend exposes module routes under /api/v1. The root health and readiness endpoints are /health and /ready. The Phase 14 specification documents 55 Express operations, including an internal webhook. The public Postman collection contains 54 requests and excludes that webhook.
Method	Route (under /api/v1)	Purpose
POST	/auth/login	Sign in
POST	/auth/refresh	Rotate refresh token
POST	/auth/logout	Revoke session
GET	/auth/me	Current authenticated user
GET / POST	/patients	Patient registry
GET	/providers	Provider directory
POST	/appointments	Book appointment
PATCH	/appointments/{id}/reschedule	Change booking slot
PATCH	/appointments/{id}/status	Appointment transition
PUT	/patients/{id}/consent	Grant or revoke consent
GET	/patients/{id}/record	Authorized patient record
POST	/appointments/{id}/encounter	Open encounter
PATCH	/encounters/{id}/notes	Update clinical notes
POST	/encounters/{id}/medications	Create synthetic medication order
POST	/encounters/{id}/lab-orders	Request laboratory test
GET	/lab/queue	Technician work queue
POST	/encounters/{id}/lab-orders/{orderId}/result	Submit result
POST	/invoices	Create invoice
PATCH	/invoices/{id}/status	Invoice transition
GET	/analytics/operations	Aggregate operations report
POST	/appointments/{id}/fhir-exchange	Exchange synthetic FHIR resources
POST	/appointments/{id}/notifications	Queue simulated notification
GET	/audit	Administrator audit metadata


The complete list is in [endpoints.md](docs/api/endpoints.md). Protected routes require an appropriate Bearer access token and server-side authorization; authentication mutations also require the configured origin.
Swagger UI and Postman
For local API exploration, run the Swagger setup script with the development frontend and API running:
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase14\setup-swagger.ps1
Open http://localhost:3100/api-docs/index.html. Use the login operation, copy the returned access token and authorize protected requests. Alternatively, import the [Postman collection](docs/api/MediCore.postman_collection.json) and the [local environment](docs/api/MediCore.local.postman_environment.json) or [container environment](docs/api/MediCore.container.postman_environment.json). Fill in the credentials and resource UUIDs locally.

Remove the generated Swagger assets before building the public demo:
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase14\setup-swagger.ps1 -Remove
Python analytics and data processing
I added a separate Python module to validate synthetic CSV and JSON records, detect duplicates and missing values, normalize timestamps and calculate operational metrics. It does not change the clinical database. The online analytics feature receives aggregate counts and durations from the Express API instead of identifiable patient records or clinical notes.

Reports include appointment status counts, scheduled capacity utilization, mean waiting time, laboratory turnaround and registered/new/served patient counts. Missing duration measurements are excluded from averages. Reports use UTC date ranges, and utilization measures reserved schedule capacity, not actual clinician working time.

Run the offline sample processing and benchmark:
cd services/analytics
& ./.venv/Scripts/python.exe -m app.processing appointments samples/appointments.csv
& ./.venv/Scripts/python.exe -m app.processing labs samples/labs.json
& ./.venv/Scripts/python.exe -m benchmarks.processing --rows 10000
& ./.venv/Scripts/python.exe -m pytest -q
cd ../..
See the [processing design](docs/architecture/clinical-processing.md) and [analytics design](docs/architecture/operational-analytics.md) for details.
Security and privacy
Security was one of the main requirements of this project. I implemented session validation, role-based permissions, ownership checks, consent enforcement, audit metadata and input validation in the backend. Access tokens are held in browser memory; refresh cookies are HttpOnly and use SameSite Strict, with Secure enabled for HTTPS. The session cache is cleared on logout.

The system also uses database transactions, parameterized queries, request limits and separate service authentication. Unauthorized record access is concealed where appropriate with a 404 response. The private notification webhook verifies HMAC signatures and timestamps and is blocked at the public gateway. The analytics service does not receive individual patient IDs or lab values.

These features are educational security controls, not a claim of regulatory compliance or production readiness.
Testing and quality checks
Run the following from the repository root:
npm run test -w '@medicore/api' -- --testTimeout=30000
npm run test -w '@medicore/web'
npm run typecheck
npm run build
Run Python tests and the additional documentation, deployment and report checks:
Push-Location services/analytics
& ./.venv/Scripts/python.exe -m pytest -q
Pop-Location
node --test scripts/phase14/contract.test.mjs
node --test scripts/phase15/probe.test.mjs
node --test scripts/phase16/incident-report.test.mjs
For the combined regression and isolated integration suites:
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase12\test-all.ps1
The runner supports Quick, Database, Capstone and Browser modes. Browser testing requires the relevant demo environment, Playwright Chromium and locally configured credentials. The database and capstone tests create temporary PostgreSQL and Redis containers; they do not target development or demo volumes.

The five incident scenarios used for the final assessment are unauthorized record access, conflicting doctor appointments, delayed notifications, incorrect laboratory association and database outage/recovery.
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase16\incident-drill.ps1
On Windows, stop local backend, worker and Prisma Studio processes before regenerating Prisma Client if the query engine DLL is locked. The incident runner writes a status-only JSON report to %LOCALAPPDATA%/MediCoreAssessment.
Dependency checks and CI/CD
npm audit --audit-level=high
npm audit --omit=dev
& .\services\analytics\.venv\Scripts\python.exe -m pip install pip-audit
& .\services\analytics\.venv\Scripts\python.exe -m pip_audit -r services/analytics/requirements.txt
GitHub Actions runs checks, dependency scanning and a temporary containerized staging smoke job. The release workflow is separate and requires the appropriate configuration and successful checks. The workflow files are available in .github/workflows.

The presence of a test or a workflow does not mean it passed. Earlier development runs included successful builds and frontend tests, as well as dependency, appointment validation and incident-runner failures that required correction. Final release verification should use the latest actual CI results, security scans, incident report and live deployment probe, rather than assuming the earlier failures are resolved.
Deployment
The assessment demonstration uses a separate Docker Compose project and a temporary Cloudflare Quick Tunnel. This provides an HTTPS link without requiring a paid server, while keeping the existing development records separate. It is not an always-on cloud deployment.

After completing the security and regression checks, prepare a fresh synthetic demo:
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase14\setup-swagger.ps1 -Remove
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\setup-demo.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\start-demo.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\seed-demo.ps1
Run Cloudflare in a separate terminal (cloudflared must already be installed):
cloudflared tunnel --url http://127.0.0.1:8181
Configure the exact generated HTTPS origin and verify the deployment:
$url = Read-Host 'Paste the generated HTTPS tunnel URL (no trailing slash)'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\set-origin.ps1 -Origin $url
node scripts/phase15/probe.mjs $url
Keep the laptop, Docker Desktop and tunnel online while the demo is being reviewed. A new tunnel may generate a different URL and require updating the origin and assessment links. Use only synthetic records, share demo credentials privately and close the tunnel when it is no longer required.
Backup and restore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\backup.ps1
$backup = Get-ChildItem "$env:LOCALAPPDATA\MediCoreDemoBackups" -Filter '*.dump' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase15\restore-check.ps1 -Backup $backup.FullName
The backup script generates a checksum. The restore check validates the dump in an isolated temporary PostgreSQL container instead of overwriting the running demo database. See the [deployment runbook](docs/runbooks/secure-deployment.md) for recovery instructions and limitations.
Development phases
I organized the work into the following phases to keep changes focused and make testing easier:
Phase	Work
01	Project initialization and service foundation
02	Clinical database and infrastructure
03	Authentication, authorization, consent and audit
04	Patient registry, departments and staff management
05	Appointment booking and waiting lists
06	Encounters, diagnoses and medication orders
07	Laboratory workflows and billing
08	Role-based frontend dashboards
09	Python clinical data processing
10	FastAPI operational analytics
11	FHIR sandbox and background notifications
12	Privacy, concurrency and workflow regression tests
13	Docker, Git workflows and CI/CD
14	Swagger, OpenAPI and Postman documentation
15	HTTPS demo deployment, backup and restore
16	Incident simulation and final assessment documentation


Phase-specific implementation and verification notes are in docs/assessments. The 16-phase implementation structure maps to the original 15 technical assessment areas.
Current limitations and future improvements
MediCore is a capstone implementation rather than a complete hospital product. The nurse workspace currently has limited permissions; dedicated nursing workflows are not implemented. The FHIR sandbox supports selected resources but is not a certified FHIR server. Laboratory data and medications are fictional, completed-result correction is not implemented, and billing does not connect to a payment gateway. Notifications are manually triggered and simulated, and analytics reports use current data rather than historical snapshots.

If I continue developing the project, I would like to add dedicated nursing workflows, more comprehensive end-to-end tests, richer reporting, notification reconciliation, a persistent cloud deployment, stronger monitoring and a fully reviewed integration layer. Actual healthcare use would require further security, privacy, clinical, legal and operational review.
Documentation
- [Architecture overview](docs/architecture/overview.md)
- [Clinical security](docs/architecture/clinical-security.md)
- [API contracts and ER diagram](docs/architecture/api-contracts.md)
- [Container platform](docs/architecture/container-platform.md)
- [Testing strategy](docs/architecture/test-strategy.md)
- [Incident response](docs/runbooks/incident-response.md)
- [Final submission checklist](docs/submission/final-checklist.md)
Author
Prince Pandey
B.Tech — Computer Science and Engineering (Artificial Intelligence)
Medi-Caps University, Indore

GitHub: PrincePandey31

I worked on MediCore to improve my understanding of full-stack development, database design, backend security, Python services, testing and deployment. The most useful part of this project was learning how to keep the different services connected while maintaining clear boundaries between users, data and operations.
