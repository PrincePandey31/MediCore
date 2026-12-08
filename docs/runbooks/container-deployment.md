# Container operations

From root, set `$c = @('-p','medicore-container','--env-file','deploy/.env.container','-f','deploy/compose.container.yml')`.

- `docker compose @c ps -a` shows all services, including the migration exit state.
- `docker compose @c logs --tail 80 migrate api worker` diagnoses startup issues. Review output before sharing.
- `docker compose @c down` stops this stack but retains data; never add `-v` unless intentionally destroying disposable synthetic data.
- `docker compose @c up -d --no-build --wait` restarts existing images.
- If migration fails, do not use `prisma migrate reset` or blindly resolve the migration. Check the SQL, migration state and database backup.
- If port 8180 is busy, change both MEDICORE_HTTP_PORT and MEDICORE_WEB_ORIGIN in the ignored container env file. Do not change the internal ports.
- If worker health fails, inspect worker and Redis logs. If Phase 12 still fails, resolve the queue initialization issue before release.

## Release / rollback

Local `local` tag is for iteration. CI release images use a commit SHA. Keep a previous image tag and compatible Compose revision, save backups before migrations, and record the previous commit. For an app-only compatible rollback, set MEDICORE_IMAGE_TAG to that previous SHA and run Compose up with `--no-build`. A schema change may require a forward fix or a verified restore; do not assume an old image can safely read a new schema. Actual backup/restore and TLS configuration are Phase 15.
