# Synthetic clinical processing

The analytics service owns transformations and aggregate calculations, not clinical records. The Express API and PostgreSQL still own patient data. This phase runs offline from files; it does not require a database or a running web server. Phase 10 can call the same functions from authenticated analytics routes.

```mermaid
flowchart LR
  A[Local synthetic CSV or JSON] --> B[Bounded file reader]
  B --> C[Pydantic row validation]
  C --> D[First valid unique ID]
  C --> E[Safe rejection metadata]
  D --> F[Aggregate calculations]
  F --> G[JSON report]
  E --> G
```

## Decisions

- File input is UTF-8 (BOM accepted). CSV uses an exact header set, with optional values left blank. Empty CSV lines are ignored by the standard reader. JSON uses a top-level array and rejects duplicate object keys. Bad file structure fails the whole operation; invalid rows in a readable file are excluded from the metrics.
- A batch is limited to 16 MiB and 50,000 records. This implementation stores the validated batch in memory, so it is not intended for very large exports. It has no filesystem writes of its own and no database writes.
- The first valid row for each appointment or lab order ID wins. Later valid duplicates are rejected; a malformed earlier row does not reserve an ID. This is deterministic for a fixed input order but not a conflict-resolution system.
- Decimal strings use the same 12 whole and 6 fractional digit limits as the Phase 7 lab API. Units match its fictional code catalog. Reference bounds must both be absent or both present, with low <= high. No clinical normal/abnormal classification is made.
- Time calculations normalize offset-aware ISO timestamps to UTC. Wait is encounter opened time minus check-in time; turnaround is recorded time minus ordered time. Missing wait timestamps reduce the measurement denominator rather than count as zero. No samples means null, not zero. Reports show sample counts.
- `DEMO-` IDs and an allowlist of fields reduce accidental use of real records. They cannot establish provenance. Only use generated fixtures, never real exports. Output contains aggregates and row numbers with safe field/error codes; it does not include IDs, raw values or input file paths.
- There is no live data connection, reconciliation of overlapping appointments across rows, provider utilization denominator, diagnosis, prediction or treatment advice. The fixture timestamps are a synthetic reporting contract, not a direct dump of the database (the current appointment model does not retain check-in time).

## Performance

Validation and aggregation use linear passes through the input. Duplicate detection uses a set. The benchmark measures generated rows, validation and aggregation together, excludes file I/O and checks expected counts and means. Report actual timing from the local machine rather than treating the number as a service-level guarantee.
