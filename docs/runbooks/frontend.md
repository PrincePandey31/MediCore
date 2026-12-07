# Frontend troubleshooting

- 503 from web API: start Express and check `curl.exe http://127.0.0.1:5100/ready`. Verify the Next server's MEDICORE_API_ORIGIN if overridden.
- 403 on login: use `http://localhost:3100` exactly and ensure backend WEB_ORIGIN agrees. Restart both processes after environment changes. Do not weaken the origin policy.
- 401: use Renew session or sign in again. Credentials are those created in Phase 3; the project has no hardcoded demo password.
- 404 or 409 on clinical operations: check assigned provider, active consent and current record state. Use Refresh before retrying a stale change.
- Empty list: use the correct role and create a synthetic record in the previous workflow first.
- Prisma EPERM: stop the backend and Prisma Studio before regenerating the client; no generation is required for this phase if Phase 7 already works.
- Browser tests: install Chromium via `npx playwright install chromium`; start both servers before running tests. If the authenticated smoke test skips, supply a local demo password.
- Never commit Playwright reports, traces, credentials or patient screenshots. Inspect `git status` and only stage reviewed synthetic evidence.
