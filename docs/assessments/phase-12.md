# Phase 12 — Privacy and workflow testing

Assessment 12 focuses on collisions, consent, role boundaries, invalid prescriptions, missing laboratory data, audit generation and cross-patient access. The new capstone ties the modules together instead of repeating isolated policy tests alone.

## Run

From the repository root, stop backend and Prisma Studio before generating the client. Start Docker Desktop. Install dependencies and ensure the analytics virtual environment is available.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase12\test-all.ps1
```

| Mode | Purpose |
| --- | --- |
| Quick | Unit tests, Python tests, typecheck and build |
| Database | Eight existing isolated database suites and the capstone/outage checks |
| Capstone | New cross-module suite and real isolated database stop/restart |
| Browser | Existing browser checks plus seven role checks (local app must be running) |
| All | Quick and Database, browser only with -IncludeBrowser |

The runner prints a status table and writes a status-only JSON file in the system temporary directory. It exits unsuccessfully if any requested suite fails. It does not fabricate evidence or claim unexecuted browser tests passed.

## Acceptance matrix

| Requirement | Evidence to capture |
| --- | --- |
| Concurrent booking | one 201, one 409; count of one appointment |
| Duplicate request | retry 200, same appointment |
| Record ownership | other patient and unrelated roles denied |
| Consent race | either allowed pre-revocation write or denied write, then subsequent denial |
| Invalid medication | empty dose rejected; no record created |
| Missing lab data | null value rejected; no result persisted |
| Wrong encounter association | 404; correct association accepted |
| Billing boundary | patient reads only own issued invoice |
| Audit | request ID matches denial audit; audit list excludes note contents |
| Queue failure | real Redis retry, one delivery audit, signed webhook |
| Database outage | health 200, readiness 503, safe 500 on login; recovery 200 |
| Browser | seven role navigation restrictions and logout cookie clearing |

The first successful local run is the assessment evidence. Record failures honestly and preserve regression tests after any fix.
