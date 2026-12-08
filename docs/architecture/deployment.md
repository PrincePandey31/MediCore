# Deployment architecture

Phase 15 reuses the Phase 13 images and Compose network. The `medicore-demo` project has its own PostgreSQL and Redis volumes, generated secrets and image tag. Only the gateway is bound to host loopback (8181). Cloudflared initiates an outbound tunnel and terminates browser HTTPS at Cloudflare. Internal communication remains HTTP on the private Docker network. The configured public origin must match both the API and Next.js bridge. Production-mode refresh cookies are Secure, HttpOnly and SameSite Strict.

```mermaid
flowchart TD
  B[Reviewer browser] -->|HTTPS| C[Cloudflare edge]
  C --> T[cloudflared on host]
  T -->|loopback 8181| G[Nginx gateway]
  G --> W[Next.js]
  W --> A[Express]
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A --> F[FHIR sandbox]
  A --> S[FastAPI]
  R --> J[Worker]
  J --> P
```

This is a synthetic assessment demo, not a production hospital service. Quick Tunnel has no uptime guarantee; a restarted tunnel changes the hostname. The host must remain on and connected. There is no external FHIR exchange or real messaging. A shared demo password gives access to all demo roles; only share it privately with an authorized reviewer and rotate after the demo. The current global login rate limiter can throttle multiple users together behind the proxy. Audit events remain in PostgreSQL and its backups; no automated purge is configured. Actual production retention, independent review, least-privilege database roles, encrypted backups and monitoring require additional implementation and policy approval.
