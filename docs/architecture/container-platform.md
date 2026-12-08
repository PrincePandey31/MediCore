# Container platform

The local Compose project uses separate volumes from `medicore-dev`. Only the Nginx gateway is published, at 127.0.0.1:8180. The UI forwards API requests on the same origin, including refresh cookies. `/health` and `/ready` route directly to the API. The signed notification webhook is blocked at the public gateway; the worker calls it over the private network.

```mermaid
flowchart TD
  Browser --> Gateway[Nginx :8180]
  Gateway --> Web[Next.js :3100]
  Gateway --> API[Express :5100]
  Web --> API
  API --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> Analytics[FastAPI :8100]
  API --> FHIR[FHIR mock :8200]
  Redis --> Worker[BullMQ worker]
  Worker --> DB
  Worker --> API
  Migrate[One-shot Prisma migrate] --> DB
```

The API, worker and FHIR mock share one compiled Node image. The migration must exit successfully before the API starts. Redis and PostgreSQL have persistent named volumes and official-image initialization. App processes run as non-root; gateway is explicitly UID 101. The database and Redis images use their standard entrypoints to drop privileges. The worker health marker is a liveness/readiness hint for Redis consumption, not proof of successful notification delivery. The API readiness probe checks database and Redis only; analytics and FHIR have separate health probes.

Secrets are generated separately from the development `.env` and injected at runtime. Never print Compose's resolved config or inspect container environment in evidence. Local HTTP is bound to loopback; the production API uses Secure cookies, which modern browsers generally accept on localhost. Public HTTP is not supported. Phase 15 must add TLS, real secret management, restricted database credentials, backups, monitoring, and infrastructure access controls. Authentication rate limiting behind the Next proxy is currently shared across users from that proxy; distributed and per-client limiting is future work. The private network is not a complete trust boundary; Redis is unauthenticated inside it. No real data is allowed.

The Node images use `npm ci` and the project's lockfile. Python dependency ranges and image tags are not digest-pinned, so reproducibility is partial. Node images retain dev dependencies and source for migration/optional local provisioning; splitting migration and minimal runtime images is a future optimization. No automatic schema rollback is attempted.
