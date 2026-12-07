# Regression test runbook

- EPERM during Prisma generation: stop only the MediCore backend and Prisma Studio, then repeat the runner. Do not delete the database.
- Port 55472 or 56482 in use: inspect `docker ps` and `Get-NetTCPConnection -LocalPort 55472,56482`. Stop only a known stale test project; do not stop unrelated services.
- Scrypt tests: the runner allows 30 seconds for backend unit tests; do not weaken password hashing to make tests finish.
- If a test fails, read the actual assertion, reproduce with `-Mode Capstone` or the appropriate older phase script, fix the cause, then rerun. The runner continues independent suites after failures, except when client generation fails.
- Cleanup failure: use `docker compose -p <exact-test-project> -f deploy/compose.test.yml -f deploy/compose.phase12.yml down -v` only after verifying the project name belongs to the failed isolated test. Never apply this command to development.
- Browser mode requires running local API and frontend, Chromium installed and the shared local demo password set in `MEDICORE_E2E_PASSWORD`. Do not run browser tests on a live hospital or production environment. Authentication rate limiting may require waiting for the one-minute window before rerunning browser tests.
- If the browser password is absent, the runner fails rather than silently treating skipped authenticated tests as success. Clear the temporary environment variable after use.
