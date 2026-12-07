# Patient registry and provider directory

The registry is the operational side of the hospital API. It does not return diagnoses, encounter notes, prescriptions or lab results. Those records stay behind the consent-aware clinical policy from Phase 3.

## Access rules

| Action | Allowed roles |
| --- | --- |
| Register, search or edit patient demographics | Receptionist |
| Read or change own name | Patient (matching account only) |
| Create and rename departments, create and edit staff | Administrator |
| List staff | Administrator |
| List departments, active doctors and their availability windows | Authenticated users |
| Add provider availability | Administrator, or the doctor for their own staff record |

The API authenticates the bearer token against the current database session. It never accepts a caller-supplied role. Clinical record permissions remain unchanged, including for administrators. Patient responses use an explicit field selection. Staff responses do not include email addresses, password hashes or session data.

## Data and concurrency

Patient registration accepts a caller-generated UUID that becomes the Patient ID. Reuse the UUID when retrying the same request. A duplicate returns 409 instead of creating a second record; use the existing ID to recover the record. A random 96-bit MRN is generated on the server and protected by the existing unique index. A registration can optionally create a patient account in the same transaction; staff creation likewise creates the user and staff record together. If either insert or the audit insert fails, the transaction is rolled back. Password hashing happens outside the transaction to keep database locks short.

Provider availability is stored as timezone-aware instants, not as local time strings. A schedule is a single window of up to 24 hours. The API takes a row lock on the provider before testing overlap and inserting a window. PostgreSQL's exclusion constraint supplies a second line of protection, including for direct database writers. Adjacent windows are valid. Booking rules, availability consumption, cancellation and waiting lists are Phase 5 responsibilities.

Patient searches support case-insensitive name fragments or exact MRN matches. Directory searches support names and department filters. Results are bounded with offset pagination, stable ordering and hasMore. Offset pagination can shift during concurrent writes; it is adequate for this small dataset. No full-text or substring index performance claim is made.

Audit rows record authorized demographic reads and writes, successful registry mutations and role or ownership denials. Audit insertion for successful patient operations is transactional. Invalid input, unique conflicts and directory reads are not all audited by this phase; production audit coverage and retention need further work. Search terms and passwords are not copied into audit records.

## Deliberate limitations

Only synthetic data is supported. Account provisioning uses a locally supplied initial password for demonstration; secure invitation, verified identity, password reset and forced password change are not implemented. No role changes, account deletion, demographic date-of-birth corrections or schedule deletions are exposed. These restrictions protect existing identity and workflow links. The directory shows availability windows, not confirmed free booking slots. The frontend is still the Phase 1 screen until Phase 8.
