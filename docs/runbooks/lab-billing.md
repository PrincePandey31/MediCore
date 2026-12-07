# Lab and billing troubleshooting

- `401`: sign in again; access tokens expire after 15 minutes.
- `403`: the current role does not have this operation. A billing officer cannot read clinical records, and a technician cannot create invoices.
- `404` on a lab result: verify the exact encounter and order IDs, current CARE consent and the assigned technician. Do not bypass the policy using Prisma Studio. On invoices, verify patient ownership and whether the invoice has been issued.
- `400`: check the JSON shape. Result values and reference limits must be decimal strings with at most six fractional digits and twelve whole digits. Use the fictional unit associated with the test code. Invoice amounts are positive integer paise.
- `409`: reload the current order or invoice status. Do not create a new ID for an uncertain retry. A conflicting result or invalid/stale invoice transition must be investigated rather than forced.
- A missing lab result after failed submission is expected: the order and result are committed together. Inspect metadata and the audit record's request ID without logging clinical values or credentials.
- If Prisma generate gives EPERM, stop MediCore Node processes and Prisma Studio and try again. Do not reset the database.
- If the isolated test port is in use, finish the other test suite before retrying; do not remove the development volumes.

Legacy IN_PROGRESS lab orders without an assigned technician, disabled technicians, consent-revoked orders and incorrect recorded results require a reviewed administrative recovery process. That recovery workflow is not provided in phase 07. Do not edit a completed result through the database to simulate a fix.
