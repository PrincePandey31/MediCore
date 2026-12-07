# Appointment workflow

The Express API owns scheduling. PostgreSQL is the source of truth; Redis is not used as a booking lock. A slot is an explicit UTC instant pair, with offset required at input. Provider timezone is display metadata. A booking must fit inside one availability window and last 5–120 minutes. These are demo policy choices, not universal hospital rules.

## Authorization

Patients can book, read, reschedule or cancel their own bookings and join their own waiting list. Receptionists can perform these operations for registered patients, plus check-in and no-show. Doctors can read appointment metadata and waiting-list entries assigned to them. Other roles are denied. No medical notes or diagnoses are returned by these routes; clinical access still requires Phase 3 consent and assignment. Booking is not consent.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> BOOKED
  BOOKED --> BOOKED: reschedule
  BOOKED --> CANCELLED: cancel before start
  BOOKED --> CHECKED_IN: receptionist checks in
  BOOKED --> NO_SHOW: receptionist after end
```

CHECKED_IN to IN_PROGRESS to COMPLETED will be handled in Phase 6 together with encounter writes. Check-in is allowed from 30 minutes before the start until the scheduled end. A patient cannot check themselves in. No-show can only be recorded after the scheduled end. Cancel and reschedule are allowed only before the start, from BOOKED.

## Concurrency and retries

The transaction first locks the patient row (same lock as consent operations), then the provider row (same lock as schedule creation), then the appointment row when updating. Re-read current state after acquiring locks. Check availability and overlaps within the transaction. The doctor exclusion constraint from Phase 2 and new patient exclusion constraint remain the database backstop. Half-open intervals allow adjacent bookings. CANCELLED and NO_SHOW do not reserve time. Successful mutation and its audit record commit together. Denied resource requests and conflicts are audited separately after rollback, without recording unverified patient IDs.

Client-generated booking UUIDs are persisted as appointment IDs; a SHA-256 fingerprint of the original normalized request identifies matching retries even after a later reschedule or cancellation. A matching retry returns the current representation with HTTP 200 and replay=true; a changed payload returns 409. The fingerprint is not returned. Existing rows created before this phase cannot be replayed as original requests. Rescheduling includes the expected old timestamps to detect stale writes; identical target slots are safe no-ops. These are not general-purpose exactly-once guarantees. IDs are not authorization credentials.

A partial unique index permits one unfulfilled wait entry per patient/provider. Entries are listed oldest first. A booking can specify a waitingListId belonging to the same patient/provider; marking that entry fulfilled, creating the appointment and auditing both are atomic. If the booking fails, the entry remains active. Cancellation does not automatically reopen an entry. Staff manually coordinate offers; automatic promotion, withdrawal and notifications are not implemented yet.

## Boundaries

No external notification is sent, no clinical decisions are made, and no real patient data is accepted for this assessment. Direct database writers can bypass API availability and transition checks, so write access must remain restricted. The constraints do prevent time conflicts and duplicate active waiting-list entries. This is an educational system, not a clinical production system.
