# Lab and billing design

Lab and billing belong to the Express business API. They share PostgreSQL, not the analytics service. A lab result belongs to one lab order; its patient is derived through the encounter and appointment. The API does not accept a patient ID on result submission. The existing unique result-to-order relationship prevents a second result. A new optional foreign key links a lab order to its assigned technician's staff record.

```mermaid
erDiagram
  PATIENT ||--o{ APPOINTMENT : attends
  APPOINTMENT ||--o| ENCOUNTER : starts
  ENCOUNTER ||--o{ LAB_ORDER : requests
  STAFF o|--o{ LAB_ORDER : claims
  LAB_ORDER ||--o| LAB_RESULT : produces
  PATIENT ||--o{ INVOICE : receives
```

The doctor must be assigned to an active encounter and have CARE consent to create or cancel an order. Patients can read their own orders; only completed results are returned. The technician queue exposes order IDs, encounter IDs, fictional test codes and status, not demographics or notes. The queue selects currently consented orders; the claim and result endpoints check consent again inside a transaction. A technician can claim an unassigned order and only that technician can submit its result. A revoked consent stops further processing until restored. A claim can outlive the encounter so that a lab can finish a previously ordered test; the doctor cannot use this route to reopen a closed encounter.

Writes lock patient, provider, appointment and encounter in the existing order, then the lab order. Consent updates take the patient lock. A result and the order's COMPLETED status are committed together, with audit metadata. Matching repeated result submissions return the previous result, and conflicting submissions return 409. Decimal strings are checked for scale and precision and stored with PostgreSQL DECIMAL(18,6). Reference bounds are optional as a pair. The two test codes are fictional; neither the unit mapping nor the reference range has clinical meaning.

Billing is separate from clinical access. Billing officers receive patient IDs through the synthetic administrative handoff, can create invoices with a manually specified amount and can issue, void or mark them paid. Patients can read only their own non-draft invoices. Amounts are integer paise, not floating point; currency is INR. The invoice ID identifies a creation retry, while a locked invoice row and expected status guard status changes. PAID and VOID are terminal states. Payment is only a simulated status; no payment provider, bank details, invoice line items, tax or refunds are implemented. Different invoice IDs can create different invoices for a patient; no automatic encounter-to-invoice pricing or duplicate-charge detection is claimed.

The new migration adds only the technician assignment and index; existing orders are not modified. Historical unassigned IN_PROGRESS orders are not claimable by this workflow and need explicit review. Technician reassignment, specimen barcodes, result correction, department-specific lab queues and nurse permissions are not implemented. Audit entries contain identifiers and outcomes, not notes or result values. The database protects referential integrity; role and state checks are enforced by the API, not independent database authorization policies. This is a synthetic educational system, not validated clinical or accounting software.
