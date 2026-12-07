# Architecture notes

## Service boundaries

The browser uses Next.js for the interface. Express will own business rules, authorization, audit events and writes to PostgreSQL. The Python service will handle bounded operational reporting from validated synthetic inputs. It will not make diagnoses, recommend treatment or write authoritative clinical records. Redis will support cache and retry-safe jobs once introduced.

```mermaid
flowchart LR
  Browser --> Web[Next.js]
  Browser --> API[Express API]
  API -. planned .-> DB[(PostgreSQL)]
  API -. planned .-> Redis[(Redis)]
  API -. planned .-> Analytics[FastAPI analytics]
```

Solid arrows are Phase 1 interactions; dashed arrows are planned. FastAPI runs independently for now.

## Decisions

- Separate services make the analytics boundary explicit without distributing core clinical transactions.
- PostgreSQL will own records and enforce integrity. The appointment overlap rule should be enforced at the database, not just checked in JavaScript.
- Record access must combine roles, relationships and consent; CORS is not authorization.
- Generate request IDs at the API boundary. Avoid including request bodies or clinical details in logs.
- Local ports 3100, 5100 and 8100 reduce conflicts with other training projects. They can still be occupied; check before starting.

## Limits

No real patient data, production claims or compliance assertions. The current readiness response only covers the running process. Later phases will add dependency checks and authentication before any clinical routes are exposed.
