# Phase 03 — Clinical data security (Assessment 04)

## Setup

Install the Phase 3 package after Phase 2. From the root:

```powershell
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\setup-env.ps1
npm run db:generate -w '@medicore/api'
npm run db:validate -w '@medicore/api'
npm run db:migrate -w '@medicore/api'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\seed-auth.ps1
npm run dev:api
```

The seed is restricted to local medicore_dev. Choose a demo-only password; all eight synthetic users share it for this local exercise. Re-running the seed revokes existing demo sessions but does not restore revoked consent or reset existing appointment state. Do not seed these accounts into any public deployment.

## Endpoints

All endpoints are under `/api/v1`.

| Method | Path | Authentication |
| --- | --- | --- |
| POST | /auth/login | JSON email/password + Origin |
| POST | /auth/refresh | Refresh cookie + Origin |
| POST | /auth/logout | Bearer + Origin |
| GET | /auth/me | Bearer |
| GET | /patients/:id/record | Bearer + resource policy |
| PUT | /patients/:id/consent | Bearer + patient ownership |
| GET | /audit?page=1&limit=25 | Administrator bearer |

Consent body: `{"providerId":"<staff UUID>","scope":"CARE","status":"REVOKED"}`. The provider ID is returned as staffId by the doctor's /auth/me. The patient ID is returned by the patient's /auth/me. Use `Origin: http://localhost:3100` for the three auth POSTs. Postman should retain the refresh cookie automatically. Keep separate cookie jars when demonstrating different accounts; never export tokens in evidence.

## Tests and evidence

```powershell
npm test
npm run typecheck
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase03\test-security.ps1
```

Capture actual output, demonstrate patient self-access, a cross-patient 404, doctor access with consent, revocation, refresh replay and session logout. Redact all tokens, passwords and environment values. Tests are authored but results must be captured on the learner machine. See clinical-security.md for the design and known limitations.
