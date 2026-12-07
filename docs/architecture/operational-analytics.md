# Operational analytics

The API owns PostgreSQL access and checks the current user session and administrator role. It selects a UTC date cohort, performs aggregate SQL in one statement, then sends only counts and durations to FastAPI. The Python service validates the snapshot and computes report metrics. The browser calls Express through the existing same-origin proxy. No database credentials, patient identifiers, notes, or lab values are sent to Python. The report access decision is audited before a successful response.

```mermaid
flowchart LR
  Web[Admin workspace] --> Proxy[Next.js API bridge] --> API[Express session and role checks]
  API --> DB[(PostgreSQL aggregate query)]
  API -->|Token and aggregate JSON| Python[FastAPI report calculation]
  API --> Audit[(Audit records)]
```

## Metric definitions

- Appointment count: current statuses for appointments whose scheduled start falls in the UTC half-open date range. This is not a historical status snapshot.
- Capacity: sum of provider availability intervals clipped to the selected range. Reserved time: intersections of non-cancelled, non-no-show appointments with those intervals. The existing non-overlap constraints prevent double-counting. This is scheduled utilization, not actual clinician working time.
- Wait: earliest allowed `APPOINTMENT_CHECKED_IN` audit event for the same appointment and patient, up to encounter opening. Only in-progress and completed appointments qualify. Missing samples are reported separately.
- Lab turnaround: completed orders created in the period, with a result timestamp no earlier than order creation. Orders without a valid result contribute to the missing count.
- Population: registered patients before the end date, new registrations during the interval, and distinct patients with in-progress/completed appointments in the cohort. No demographic breakdowns or patient-level records.
- Means and utilization are null when the denominator is zero. Counts are zero when empty.

## Security and trade-offs

The shared token is separate from JWT secrets and is supplied only through the local environment. FastAPI is bound to loopback during development. Requests use fixed upstream configuration, constant-time token comparison, strict input and an 8 KiB payload limit. The business API uses a four-second upstream deadline, no redirects and no automatic retries. SQL uses parameterized dates, a five-second statement timeout and a bounded range (31 days). The analytics endpoint is unavailable when the service fails, but existing appointment APIs remain operational. Production should keep FastAPI private, rotate credentials and use encrypted service transport. Aggregate reporting is suitable only for synthetic data; small counts may identify individuals in real-world use.

There is no new database migration. Existing indexes support patient/time lookups but large-scale query plans have not been measured. Future tuning should use EXPLAIN ANALYZE on synthetic data. No historical warehouse, patient-level predictions, medical recommendations, or real-time analytics are provided.
