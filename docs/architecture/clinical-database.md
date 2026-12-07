# Clinical database

PostgreSQL owns clinical and operational records. Redis is not a source of clinical truth. Prisma provides typed queries and migration history; the appointment exclusion constraint and check constraints are maintained in SQL because Prisma does not model them directly.

```mermaid
erDiagram
  USER ||--o| PATIENT : account
  USER ||--o| STAFF : account
  DEPARTMENT ||--o{ STAFF : contains
  STAFF ||--o{ PROVIDER_SCHEDULE : offers
  STAFF ||--o{ APPOINTMENT : attends
  PATIENT ||--o{ APPOINTMENT : books
  STAFF ||--o{ WAITING_LIST_ENTRY : receives
  PATIENT ||--o{ WAITING_LIST_ENTRY : requests
  APPOINTMENT ||--o| ENCOUNTER : opens
  ENCOUNTER ||--o{ DIAGNOSIS : records
  ENCOUNTER ||--o{ MEDICATION_ORDER : contains
  ENCOUNTER ||--o{ LAB_ORDER : requests
  LAB_ORDER ||--o| LAB_RESULT : returns
  PATIENT ||--o{ INVOICE : receives
  PATIENT ||--o{ CONSENT : grants
  STAFF ||--o{ CONSENT : receives
  USER o|--o{ AUDIT_RECORD : acts
  PATIENT o|--o{ AUDIT_RECORD : concerns
```

## Decisions

- UUID keys avoid sequential identifiers but do not provide authorization. Foreign keys restrict deletion of referenced records. Patient identity for an encounter is derived from its appointment; lab results derive their encounter from the lab order rather than accepting an independent patient identifier.
- Store appointment times as timezone-aware timestamps, and the provider's IANA timezone separately. The exclusion uses `[start,end)` so adjacent appointments are valid. Cancelled and no-show bookings do not block a slot. The database rejects overlapping active/historical completed slots, even for concurrent requests. Provider schedule coverage and doctor-role validation belong to the booking service in later phases.
- Monetary amounts are integers in minor currency units; laboratory values use exact decimals. This first model supports one result per order; multi-analyte panels and result corrections are not implemented yet. Clinical records must never be silently reassigned by future APIs.
- Consent stores the latest grant/revocation per patient, provider and scope. Phase 3 must update consent and its audit trail atomically, enforce access on every request and protect audit writes from tampering. The schema by itself does not enforce privacy policy or audit immutability.
- Local Docker uses a development owner account and loopback-only ports. Production migration and application privileges must be separated before deployment.

References: https://www.postgresql.org/docs/current/rangetypes.html and https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/unsupported-database-features
