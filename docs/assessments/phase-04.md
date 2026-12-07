# Phase 04 — Patient registration and staff directory

Assessment 02 (partial): patient registration and hospital backend APIs. Provider availability also supports Assessment 07. This phase does not complete either assessment on its own.

## Setup

From the repository root, with Docker Desktop running:

```powershell
npm install
docker compose -p medicore-dev -f deploy/compose.dev.yml up -d --wait
npm run db:validate -w '@medicore/api'
npm run db:generate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
npm run dev:api
```

Phase 3 environment and demo accounts must already exist. The new migration adds a schedule exclusion constraint; it does not add tables. If existing windows overlap, migration will fail rather than discard records. See the registry runbook.

## API reference

Base URL: `http://127.0.0.1:5100/api/v1`. Obtain a token using `POST /auth/login` with `Origin: http://localhost:3100`, then set `Authorization: Bearer <accessToken>` for every registry call. JSON requests require `Content-Type: application/json`.

| Method and route | Role / behavior |
| --- | --- |
| POST /patients | Receptionist, create demographics and optional account (201) |
| GET /patients?q=&page=1&limit=25 | Receptionist, search (200; omit q when empty) |
| GET /patients/:id | Receptionist or patient owner (200) |
| PATCH /patients/:id | Receptionist or owner, name fields only (200) |
| GET /departments | Any authenticated role (200) |
| POST /departments | Admin, create (201) |
| PATCH /departments/:id | Admin, rename (200) |
| GET /staff | Admin, list (200) |
| POST /staff | Admin, create a non-admin staff account (201) |
| PATCH /staff/:id | Admin, edit display name, department or timezone (200) |
| GET /providers | Any authenticated role, active doctors only (200) |
| GET /providers/:id/schedules?from=...&to=... | Authenticated, bounded availability range (200) |
| POST /providers/:id/schedules | Admin or owning doctor, new window (201) |

Lists return `items`, `page`, `limit`, and `hasMore`. Staff and provider lists accept `departmentId`, `q`, `page`, `limit`. Schedule lists require timezone-qualified `from` and `to`, at most 31 days, and accept page and limit.

### Register a synthetic patient

Generate a UUID using `[guid]::NewGuid().ToString()` in PowerShell. Keep it for retries.

```json
{
  "registrationId": "594542b9-c90c-4abe-bfd0-7c68fda9a428",
  "givenName": "Demo",
  "familyName": "Patient",
  "birthDate": "2000-02-29"
}
```

Optionally include `account: { email, password }` with a unique synthetic address and a private local password of 12–128 characters to enable patient login. Do not commit the password. Registration returns `patient` with ID, MRN, names and birthDate. A repeat registration UUID returns 409; it does not create another patient or leave an orphan account.

### Create a department and doctor

As administrator, POST `/departments` with `{"name":"General Medicine Demo"}`. Copy the returned `department.id`. POST `/staff` with `displayName`, `departmentId`, `role` (DOCTOR, NURSE, RECEPTIONIST, LAB_TECHNICIAN or BILLING_OFFICER), optional IANA `timezone`, and `account` containing a synthetic email and a private local password. The response's `staff.id` is the provider ID when the role is DOCTOR. Login with the new account to test the ownership rule.

### Provider schedule

POST `/providers/:id/schedules` with future `startsAt` and `endsAt`, e.g. `2030-01-15T09:00:00+05:30` and `2030-01-15T12:00:00+05:30` (choose a future date at the time of testing). Create an overlapping window for the same provider; expect 409. Choose the exact end of the first window for the next start; adjacency is allowed. To list, supply matching `from` and `to` query parameters (URL-encode plus signs in offsets, or use UTC Z timestamps).

## Errors

400 invalid data; 401 missing or invalid session; 403 disallowed role; 404 inaccessible/missing record; 409 duplicate registration, department, email or conflicting interval. Errors follow the existing request-ID envelope. No stack traces are returned.

## Verification

```powershell
npm test
npm run typecheck
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase04\test-registry.ps1
```

Run Phase 3 security and Phase 2 database suites separately to check regression behavior. Integration tests use a fresh Docker database at port 55472. Do not run the suites simultaneously. Save actual test output and redacted Postman screenshots. Do not record demo passwords, cookies or bearer tokens.

See [registry design](../architecture/patient-registry.md) for permissions, transaction boundaries and known limitations.
