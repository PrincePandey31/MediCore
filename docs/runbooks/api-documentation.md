# API documentation troubleshooting

- Swagger returns 404: run the setup script and restart the frontend. Check `apps/frontend/public/api-docs/index.html` and `openapi.json` exist. Use `http://localhost:3100/api-docs/index.html`, not the Express port.
- Blank UI: confirm npm pack and tar extraction succeeded; inspect the browser console and local CSS/JS requests. Do not disable security checks or load third-party CDN scripts as a workaround.
- 401: login again and use a current access token; clear stale Swagger or Postman authorization.
- 403: check actual role and configured Origin. Browser mutations should use the same-origin frontend. Postman uses an explicit Origin header. Do not disable backend authorization or CSRF protection.
- 404: verify the correct synthetic resource UUID, relationship and consent. The private webhook is intentionally unavailable through the gateway.
- 409: reload the record, verify version/state and requested slot; use a new ID only for a new operation.
- 503: inspect API readiness, database/Redis status and relevant internal service. Do not reset the database.
- Contract route mismatch: compare the route inventory with local source and adjust the contract if routes changed. Do not delete tests to silence a failure.
- Remove generated docs before cloud builds: run the setup script with `-Remove`. Keep the tracked docs and blank environment templates.
