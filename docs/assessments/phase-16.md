# Phase 16 — Assessment 15: Healthcare incident simulation

The learner brief calls for investigation of unauthorized record access, appointment conflicts, delayed notifications, database outages and incorrect laboratory result association. Phase 16 reuses the Phase 12 capstone integration tests and outage test rather than duplicating business logic. It collects five status-only scenario results and fails the overall drill if the child runner fails or any expected marker is absent.

## Execution

From the repository root, stop local development processes that lock Prisma's Windows engine (leave Docker Desktop running). Run `node --test scripts/phase16/incident-report.test.mjs`, then `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/phase16/incident-drill.ps1`. The isolated test runner uses ports 55472 and 56482 and unique Docker project names. Never deliberately interrupt the public demo database. The output report is stored under `%LOCALAPPDATA%/MediCoreAssessment`.

Complete `docs/incidents/incident-report-template.md` using actual results, and review `docs/submission/final-checklist.md`. Preserve real evidence for the evaluator and distinguish observed failures from untested scenarios. A passing incident drill alone is not a release approval. All earlier tests, CI scans, deployment and restore verification must also pass.
