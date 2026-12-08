# API contracts and service boundaries

The route inventory and OpenAPI document are a public-facing contract for the synthetic educational API. The Express route modules and database constraints remain the source of truth. Update the contract and Postman request whenever a route changes. Preserve restrictive role and ownership policies; the specification does not grant access.

```mermaid
flowchart TD
  Browser[Browser / local Swagger] --> Web[Next.js same-origin API bridge]
  Postman[Postman direct dev requests] --> API[Express REST API]
  Web --> API
  API --> DB[(PostgreSQL)]
  API --> Redis[(Redis BullMQ)]
  API --> Analytics[FastAPI aggregate analytics]
  API --> FHIR[Private FHIR sandbox]
  Redis --> Worker[Notification worker]
  Worker --> DB
  Worker -->|Signed acknowledgement| API
```

The Docker gateway routes public traffic through the frontend and forwards root health/readiness to Express. It blocks the private notification webhook; the worker calls it internally. The contract records this webhook using `x-internal` and an HMAC header security scheme. The public Swagger copy and Postman collection exclude it. FastAPI has its own native `/docs`; its internal report endpoint and service authentication are not public Express endpoints. FHIR exchange requires a separate RECORD_EXCHANGE consent. The sandbox is not a certified FHIR implementation.

## Database relationships (logical ER diagram)

```mermaid
erDiagram
  USER ||--o| PATIENT : account
  USER ||--o| STAFF : account
  USER ||--o{ AUTH_SESSION : owns
  AUTH_SESSION ||--o{ USED_REFRESH_TOKEN : rotates
  DEPARTMENT ||--o{ STAFF : contains
  STAFF ||--o{ PROVIDER_SCHEDULE : offers
  PATIENT ||--o{ APPOINTMENT : books
  STAFF ||--o{ APPOINTMENT : assigned
  PATIENT ||--o{ WAITING_LIST_ENTRY : joins
  STAFF ||--o{ WAITING_LIST_ENTRY : requested
  APPOINTMENT ||--o| ENCOUNTER : opens
  ENCOUNTER ||--o{ DIAGNOSIS : contains
  ENCOUNTER ||--o{ MEDICATION_ORDER : contains
  ENCOUNTER ||--o{ LAB_ORDER : requests
  STAFF o|--o{ LAB_ORDER : claims
  LAB_ORDER ||--o| LAB_RESULT : produces
  PATIENT ||--o{ INVOICE : receives
  PATIENT ||--o{ CONSENT : grants
  STAFF ||--o{ CONSENT : receives
  USER o|--o{ AUDIT_RECORD : acts
  PATIENT o|--o{ AUDIT_RECORD : concerns
  APPOINTMENT ||--o{ NOTIFICATION_JOB : triggers
  USER ||--o{ NOTIFICATION_JOB : requests
```

This logical diagram omits columns, indexes, nullable details and migration-specific exclusion constraints. See `apps/backend/prisma/schema.prisma` and the seven migrations for the full implementation. Patient account linkage is optional; clinical actions require a verified session, resource relationship and appropriate consent. The notification model stores synthetic delivery receipts, not external contact details.

## Contract maintenance

1. Update implementation and test role restrictions.
2. Update OpenAPI paths, request/response schemas, errors and examples; regenerate or edit the matching Postman request.
3. Run static contract checks, live smoke checks and relevant Phase 12 tests.
4. Review changes for accidentally committed credentials, sensitive examples or internal endpoint exposure.
