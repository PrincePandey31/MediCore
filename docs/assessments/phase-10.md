# Phase 10 — FastAPI clinical analytics (assessment 06)

## Setup

From the project root run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\setup-env.ps1`. Stop the old analytics process before starting the new one with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\start-analytics.ps1`. Restart Express to load the token. PostgreSQL and Redis must be running. Start the web app and sign in as the administrator, then select Analytics.

## API contract

`GET /api/v1/analytics/operations?from=2026-12-01&to=2026-12-08` takes UTC calendar dates with an exclusive end and a maximum interval of 31 days. Requires an administrator bearer access token. Returns from, to, timezone, appointments, laboratory, and population sections. Invalid ranges return 400, absent sessions 401, unauthorized roles 403, and dependency failures 503. The response is not cached by HTTP.

`POST /internal/v1/operational-report` accepts the aggregate JSON contract in `services/analytics/samples/operations.json`. It requires a separate service bearer token, is not a browser endpoint, and accepts at most 8 KiB. It returns aggregate report metrics. Invalid input returns 400, unauthorized services 401, oversize 413, wrong media type 415, and missing token configuration 503. Health endpoints remain process-only.

For sample input/output, use the supplied sample and `samples/operations.expected.json`. The sample has 4 appointments, 25% scheduled utilization, mean wait 15 minutes and lab turnaround 90 minutes. Those numbers are not live database statistics.

## Verification

- `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\test-analytics.ps1` runs Python tests and the aggregate benchmark.
- `npm test`, `npm run test -w "@medicore/web"`, `npm run typecheck`, and `npm run build` check the existing application and new code.
- `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase10\test-db.ps1` starts an isolated test database and verifies the SQL aggregate payload, role enforcement, audit and safe upstream failure. A local HTTP stub checks the contract; it does not run FastAPI.
- For end-to-end evidence, start all three real services, open the administrator Analytics tab, choose dates that include synthetic appointments, and compare counts to Prisma Studio. Stop FastAPI and refresh; verify the safe unavailable state. Restart and verify recovery. Check that a patient does not have the analytics tab and receives 403 for a direct API request.

Benchmark only measures validation and report calculation, not SQL or HTTP latency. Record your real test runs rather than copying example output. See architecture notes for definitions and limitations.
