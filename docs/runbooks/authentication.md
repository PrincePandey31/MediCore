# Local authentication troubleshooting

- API fails on JWT_SECRET: run phase03/setup-env.ps1 and restart the backend. Never print the secret.
- 401: check that demo seeding succeeded, use the correct password or log in again; expired or revoked sessions cannot be reused.
- 403 ORIGIN_DENIED: use the exact WEB_ORIGIN value in the Origin header for authentication POST requests.
- 404 for clinical records: check ownership, doctor care assignment and current CARE consent. Do not bypass authorization to debug.
- 429: allow the local limiter window to expire; avoid repeated parallel refresh requests.
- Refresh fails in a browser: verify the frontend and API use the same hostname and credentials are included. Do not disable the cookie protections.
- Test port 55472 in use: stop the existing isolated test stack; never run destructive cleanup against development data.
