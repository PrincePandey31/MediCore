# MediCore incident simulation report

Author: Prince Pandey  
Run date (UTC): [enter]  
Commit tested: [enter git rev-parse HEAD]  
Environment: isolated synthetic PostgreSQL and Redis containers  
Evidence: [attach status-only incident JSON and reviewed screenshots]

This is a simulation report, not a record of actual patient harm. Fill in the observed outcome and timings after execution. A missing marker is not a successful test. Do not invent root causes, actual results or timestamps.

| Scenario | Reproduction | Expected control | Observed outcome / evidence |
|---|---|---|---|
| Appointment conflict | Concurrent bookings for the same doctor and slot | One 201 and one 409; one persisted booking; replay is idempotent | Pending |
| Unauthorized access | Role/ownership checks, concurrent consent revocation and clinical update | Unrelated records hidden; later writes denied; audit request ID correlates | Pending |
| Delayed notification | Controlled first-attempt failure on a real isolated Redis queue | Retry succeeds, exactly one delivery audit, signed acknowledgement | Pending |
| Database outage | Stop isolated PostgreSQL, check health/readiness and restart | Liveness 200, readiness 503 then 200, sanitized failure and retained records | Pending |
| Incorrect lab association | Submit missing value or wrong encounter/order association | Reject invalid requests; no invalid persisted result; valid association succeeds | Pending |

## Investigation and response (repeat for each incident)

- Scenario and simulated impact:
- UTC detection, containment, recovery and verification times:
- Expected versus actual behavior:
- Correlation ID or sanitized test evidence:
- Root cause (observed or hypothesized; distinguish them):
- Containment and correction:
- Regression test and actual result:
- Recurrence prevention, owner and follow-up:

## Known earlier issue to investigate if reproduced

An earlier Phase 12 attempt passed competing bookings but failed with `Connection is closed` from ioredis. A queue initialization/lifecycle correction was proposed. Record whether the corrected code actually passes; do not state that the issue is resolved until the rerun succeeds. If a failure occurs before later scenarios, list those as not confirmed.

## Sign-off

Overall status: [pending / passed / failed]  
Outstanding release blockers: [enter]  
Reviewer or maintainer: [enter]  
