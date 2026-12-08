# MediCore API guide

This is a checked-in contract for the Express API as delivered in Phases 1–13. The OpenAPI 3.0.3 document describes 55 operations, including the internal notification webhook and three system endpoints. The Postman collection has 54 requests; it deliberately excludes the private webhook. The contract is manually maintained, not generated from Zod or enforced by the specification itself.

## Local setup

From the repository root, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase14\setup-swagger.ps1`. This downloads the pinned `swagger-ui-dist@5.36.0` package with npm scripts disabled, extracts the UI assets and copies them to an ignored public directory in the frontend. It does not change the application's package manifests or lockfile. No CDN or external validator is used while exploring the API. Start the existing backend and frontend using `npm run dev:api` and `npm run dev:web` in separate terminals, with the development database and Redis running. Browse `http://localhost:3100/api-docs/index.html`. Use the default same-origin server for application routes. For `/health` and `/ready`, select the direct backend server. Direct Express mutations from a browser may be rejected by its origin or cookie policy; use the same-origin bridge.

Use synthetic data only. Swagger's examples are illustrative: replace UUIDs with real synthetic IDs from your database, choose future time slots in the provider's availability and log in as the proper role. The browser supplies the Origin header and stores the refresh cookie. Execute `/auth/login`, copy its `accessToken` into Authorize (Bearer token without the `Bearer ` prefix), then call `/auth/me`. The access token expires after 900 seconds; refresh uses the HttpOnly cookie, not a manually pasted secret. Re-authorize with the rotated access token. Logout revokes the server session; also clear the Swagger authorization field. Do not publish captured tokens or patient-level payloads. Swagger and the application share the same local origin and cookie jar: log out from one before switching roles in the other.

The UI filters out the internal webhook. The full specification remains in `docs/api/openapi.json`. Remove locally generated Swagger assets before building deployment images: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\phase14\setup-swagger.ps1 -Remove`. Do not publish the explorer on a public server. The ordinary Docker build does not generate it automatically.

## Postman

Import `MediCore.postman_collection.json` and one of the two environment templates in this directory. Select the local environment for development, or the container environment for the Phase 13 gateway. For direct dev, `baseUrl` is `http://127.0.0.1:5100/api/v1`, `healthBaseUrl` is `http://127.0.0.1:5100`, and `origin` is `http://localhost:3100`. For the container stack all three use localhost:8180 (with `/api/v1` appended to baseUrl). Use the exact configured origin. The API version request (`GET /api/v1/`) is documented for direct development only; the frontend catch-all bridge does not expose the bare API root. Skip that request when using the container environment. Set `email` and `password` in your local environment, then send Login; its test script stores the returned access token in the selected environment. Logout clears it. Refresh requires the cookie jar and HTTPS/Secure-cookie behavior as appropriate; for local HTTP containers, re-login if the cookie is not retained. Tokens must never be exported or synced to a shared environment. All templates have blank passwords and tokens.

Fill entity IDs manually; the collection does not invent existing records or automatically run the entire workflow. Generate new client IDs with `[guid]::NewGuid().ToString()` in PowerShell. Reuse an ID only for the same idempotent operation; for a new medication or lab order use a different orderId. Replace date examples and expected versions/statuses with actual synthetic record state. Postman requests with optional filters can be edited manually. Run requests individually; avoid unattended collection runs that mutate records.

## Demonstration sequence

1. Admin: create a department and staff if not already seeded; add a future provider schedule. Get provider ID from the provider directory (staff ID, not user ID).
2. Receptionist: register a synthetic patient or select an existing linked demo patient; book an appointment using a fresh bookingId and a valid slot.
3. Patient: grant CARE consent and optionally RECORD_EXCHANGE consent to the assigned doctor. Verify a second patient cannot read the first patient's record.
4. Receptionist: check in within the permitted time window. Doctor: start an encounter, add a synthetic diagnosis and medication order, and request a lab order.
5. Technician: claim the order and submit a fictional DEMO-A or DEMO-B result. Doctor: read the result; optionally invoke FHIR exchange while the appointment is active and exchange consent is granted; close the encounter.
6. Billing officer: create and issue an invoice, then record simulated payment. Patient: view the non-draft invoice and own clinical record.
7. Admin: query audit metadata and operational analytics. Use UTC dates with an exclusive end date for analytics.

## Errors and API conventions

Express error envelope: `{"error":{"code":"INVALID_INPUT","message":"Invalid request data","requestId":"<UUID>"}}`. The same request ID is returned as X-Request-ID by Express. The Next.js bridge or Nginx can generate their own errors (e.g. a proxy-generated error without code/requestId, or an HTML gateway response). Error examples are representative; use the status, request ID and actual code from the response. Readiness failure uses `{ "status": "unavailable", "service": "medicore-api" }` with 503 instead of the error envelope.

| HTTP | Meaning / next action |
| --- | --- |
| 400 | Invalid field, range, malformed JSON or timestamp. Correct input. |
| 401 | Missing/expired access token, invalid credentials or callback signature. Authenticate appropriately. |
| 403 | Role or request origin denied. Do not bypass authorization. |
| 404 | Missing or concealed resource; do not infer another patient's record exists. |
| 409 | Appointment overlap, stale version/status, or conflicting client ID. Reload, then retry only if appropriate. |
| 413 | Request exceeds 128 KiB API limit. Reduce body size. |
| 429 | Authentication rate limit. Respect Retry-After if available. |
| 500 | Unexpected error. Use request ID to locate sanitized server logs. |
| 503 | Dependency unavailable. Check readiness and recover the service. |

List routes generally accept page 1–1000 and limit 1–100; the audit list does not return hasMore. Explicit timezone offsets are required for schedule and appointment timestamps. Birth dates use YYYY-MM-DD. Laboratory numeric input and serialized decimal output use strings. Invoice amounts are integer paise. Clinical fields and payment states are synthetic educational examples, not medical advice or financial transactions.

## Contract checks

Run `node --test scripts/phase14/contract.test.mjs` from the root. It checks literal Express route coverage, path parameters and auth metadata, examples against the subset of schema features used here, and collection coverage/blank secrets. It is not a full OpenAPI standards validator, and does not prove implementation semantics. Run `node scripts/phase14/smoke.mjs` against the running dev stack, or append `--container` for the Phase 13 gateway. The smoke checks health, readiness, two unauthenticated routes, invalid login input and wrong Origin; no clinical records are modified. Repeat only after the authentication rate-limit window if necessary. Full role and consent semantics remain covered by the existing Phase 12 regression suite.

To include static contracts in GitHub Actions, add `- run: node --test scripts/phase14/contract.test.mjs` after the `npm ci` step in the `checks` job of `.github/workflows/ci.yml`. This is optional and intentionally not auto-patched to preserve your CI edits.

References: OpenAPI 3.0.3 (https://spec.openapis.org/oas/v3.0.3), Swagger UI installation (https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/), and Postman Collection v2.1 (https://schema.getpostman.com/json/collection/v2.1.0/collection.json).
