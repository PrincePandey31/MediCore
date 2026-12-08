# Incident response runbook

All drills are confined to synthetic test infrastructure. The maintainer is the initial contact; record the evaluator's approved contact separately. No real patient data or credentials may appear in evidence.

| Symptom | Investigate | Contain / recover |
|---|---|---|
| Overlapping booking | Appointment rows, provider/time constraints, transaction conflict response | Disable affected writes if genuinely unsafe, review exclusion constraints and replay handling, rerun concurrent booking test |
| Unauthorized access | Request ID, role, ownership, consent and audit outcome | Stop exposure, revoke affected sessions if necessary, fix authorization and repeat denial checks |
| Notification delayed | BullMQ attempts, worker connection and durable receipt | Recover Redis/worker; retry same job ID through supported API, verify one receipt and acknowledgement |
| Database unavailable | /health, /ready and private container logs | Restore connectivity, check migrations and preserved records; validate backup in isolation if required |
| Lab mismatch | Order/encounter relation, assigned technician, transaction and audit | Reject wrong association; do not rewrite completed results through unsupported paths; test association and uniqueness |

The Phase 16 runner delegates to Phase 12. If a port is occupied, identify its owning process or Docker project; do not remove unrelated services. If Redis fails with `Connection is closed`, inspect the queue initialization and worker cleanup, fix the cause, rerun. If Prisma generation fails with EPERM, stop local API and Prisma Studio. If a report is incomplete, examine local diagnostic output and the Phase 12 report. Never edit the JSON to change a failure into a pass.
