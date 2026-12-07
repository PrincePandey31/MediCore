# Clinical security design

The API is the authorization boundary. A signed access token identifies a user and session, not a permanent role claim. Each protected request reads the current user and session from PostgreSQL. Inactive users, expired sessions and revoked sessions fail closed. Access tokens expire after 15 minutes; refresh sessions have a fixed seven-day lifetime. Passwords are salted scrypt hashes. Refresh tokens are random opaque values; only SHA-256 digests are persisted.

A refresh operation locks its session row and replaces the token in one transaction. Reuse of a known previous token revokes that session family. A random incorrect token does not revoke it. Clients must serialize refresh calls; a response lost after rotation can require logging in again. Logout revokes the current session. Password reset, MFA, session administration and token cleanup are not yet implemented.

## Policy for clinical summaries

| Role | Clinical summary | Consent change | Audit listing |
| --- | --- | --- | --- |
| Patient | Own record only | Own record only | No |
| Doctor | Checked-in/in-progress appointment and granted CARE consent | No | No |
| Nurse | Denied pending explicit care-team assignment model | No | No |
| Receptionist | Denied | No | No |
| Laboratory technician | Denied | No | No |
| Billing officer | Denied | No | No |
| Administrator | Denied | No | Yes, metadata only |

This is a deliberately narrow policy; later modules will introduce role-specific resource access, not blanket clinical access. A patient row lock serializes consent changes and record reads made through these routes. Subsequent appointment and clinical-write services must participate in the same locking policy. A request already authorized may finish during concurrent logout or staff deactivation. Appointment status, not a wall-clock range, defines active care in this phase. The record response is a bounded summary (20 appointments, 50 related items of each kind per appointment), not a complete export. No clinical notes, password hashes or refresh tokens are returned.

Denied reads return the same 404 as missing records. Both successful and denied authenticated record reads and consent changes are persisted to AuditRecord; audit failure aborts the operation. Login failures do not store the submitted email. Logs avoid clinical content. Audit listing excludes patient/resource identifiers. Audit tables are not yet tamper-proof against database administrators; production database permissions and retention are later work.

Refresh cookies are HttpOnly, SameSite Strict, path-scoped and Secure in production. Login, refresh and logout require the configured browser Origin. Bearer access tokens belong in client memory. Use the same hostname (localhost) for browser API and UI during later frontend integration, or a same-origin proxy in production. Phase 3 is API-only. The authentication limiter is per process and per IP (12 requests/minute, shared between login and refresh); distributed throttling and trusted proxy settings are deferred to deployment. Only synthetic data is allowed.
