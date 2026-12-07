# Phase 11 — interoperability

Assessment 08: local FHIR mock and simulated email/SMS. Run setup-env.ps1, apply the migration, start the API, FHIR mock and worker separately. Use synthetic data exclusively.

* As a patient, grant RECORD_EXCHANGE consent for the assigned doctor using PUT /api/v1/patients/:id/consent. Check in the appointment as receptionist. As doctor, POST /api/v1/appointments/:id/fhir-exchange with an empty object. Expect resource count and sandbox=true. Revoke consent and repeat: expect 404.
* As patient or receptionist, POST /api/v1/appointments/:id/notifications with {"jobId":"a fresh UUID","channel":"EMAIL"} (or SMS). Use a future BOOKED appointment. Poll GET /api/v1/notifications/:id for DELIVERED and acknowledgedAt. Repeat with the same UUID: no duplicate receipt.
* Stop Redis, submit a request and verify the API reports 503. Restart Redis and retry the same ID. Stop the API while the worker sends its callback; restart the API and use the admin retry route if the attempts are exhausted.
* POST /api/v1/notifications/:id/retry is admin-only. Invalid webhook signatures return 401.

Run npm test and scripts/phase11/test-db.ps1. The latter tests mapping and concurrent receipt creation against an isolated PostgreSQL database; it does not exercise live Redis or HTTP. Capture actual manual end-to-end results separately.
