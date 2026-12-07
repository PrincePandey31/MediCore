# Analytics troubleshooting

If the dashboard returns 503, check the analytics terminal and `/health` on port 8100. Use the phase10 start script instead of running uvicorn directly; it loads the service token from the backend environment without printing it. Restart Express after configuring the token. Do not paste credentials into issue reports. The API readiness still checks PostgreSQL and Redis; analytics is an optional dependency.

If reports show no data, check the UTC date range and existing synthetic records. The end date is exclusive. Missing wait times may mean there is no check-in audit event or the encounter has not opened. Zero available capacity produces a null utilization value, not 0%. If the aggregate query times out, try a shorter interval; inspect the query plan locally using synthetic data. Do not disable timeouts globally.

The test database script uses port 55472 and a unique Compose project. Run it separately from other isolated suites. It tears down its own volumes only. Never point integration scripts at the development or production database.
