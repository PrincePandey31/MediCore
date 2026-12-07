# Clinical encounter design

An encounter is the clinical work attached to a checked-in appointment. Express owns the records and writes to PostgreSQL through Prisma. The existing appointment ID, not a patient ID supplied in a clinical request, determines the patient and provider. Diagnoses and medication orders belong to the encounter through foreign keys.

```mermaid
flowchart TD
  UI[Authenticated client] --> API[Encounter router]
  API --> Session[Session and role check]
  Session --> TX[Transaction: patient, staff, appointment, encounter locks]
  TX --> Consent[Check ownership, active care and consent]
  Consent --> Records[Encounter, diagnoses, medication orders]
  Records --> Audit[Audit metadata]
  Audit --> DB[(PostgreSQL commit)]
```

## State and authorization

A receptionist checks in a patient via the Phase 5 API. Only the assigned, active doctor with CARE consent can start that appointment. Starting creates one OPEN encounter and sets the appointment to IN_PROGRESS. Closing sets both records to CLOSED and COMPLETED respectively in one transaction. The existing unique appointment relation prevents multiple encounters for one appointment. New partial unique indexes forbid more than one in-progress appointment for a provider or patient, even when adjacent scheduled appointments run late. No status change is possible via a generic client-supplied encounter field.

Patients can read their own encounter (including notes) and its child records, but cannot write them. Doctors can use the dedicated encounter routes only for their own checked-in or in-progress appointments with current CARE consent. After completion, the doctor loses access through these routes; Phase 3's broader patient summary rules are unchanged. Receptionists, administrators, nurses, lab technicians and billing officers cannot read or write these clinical endpoints. The later laboratory workflow will introduce narrowly scoped access. An authenticated request for another person's record returns a generic 404; disallowed roles return 403. A booked appointment or revoked consent also returns 404 to the doctor. Consent is not granted by check-in.

## Concurrency and replay

Lock order is patient, staff, appointment, then encounter. This agrees with Phase 5 booking and Phase 3 consent changes. Re-read ownership and CARE consent after locking. Clinical changes and their allowed audit records commit together. Denied access or conflict is audited outside the failed transaction, without clinical text. Row locks serialize writes for an encounter; a note version prevents lost updates even when both callers originally read the same version. A stale version returns 409. The version is scoped to notes, not child records.

Starting a previously started active encounter returns 200 and its existing ID. Diagnosis and medication creation require a client-generated UUID. A replay with identical fields on the same open encounter returns 200; a changed payload returns 409. A duplicate ID in another encounter cannot return that record. The medication status endpoint requires expected and desired states, accepts only forward transitions, and supports replay of a transition already reached. Once care is closed or consent is revoked, earlier authorization cannot be used to replay a write. The close endpoint returns 404 on retry after completion, since the doctor no longer has active care through this route. A patient may independently verify completion.

## Medication and diagnosis limits

Medication and diagnosis fields are bounded strings, not clinical advice or validated medical terminology. Use fictional labels only. The workflow tracks ORDERED -> IN_PROGRESS -> COMPLETED, or ORDERED/IN_PROGRESS -> CANCELLED. These are educational record states, not dispensing or administration instructions. Orders may remain ORDERED when the visit closes; subsequent modification is intentionally prohibited in this phase. There is no pharmacy integration, clinical code validation, dose safety validation, amendment history, medication interaction check, or automated diagnosis. Notes are versioned for concurrency but old note contents are not retained. Real clinical deployments need a different, reviewed clinical governance model.

## Audit and storage

Read/write audits include actor, patient when known, action, target identifier, outcome and request ID, never note or diagnosis text, medication details or credentials. Authenticated unauthorized role and record decisions, plus business conflicts, are audited; malformed input and unauthenticated requests use existing error handling. All list results are paginated with stable ordering. Clinical responses are marked no-store. The database retains the existing encounter timestamp constraint and gains a nonnegative notes-version constraint. No new table is needed.
