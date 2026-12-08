# API route inventory

All module paths are under `/api/v1`; `/health` and `/ready` are root endpoints.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/login` | Anonymous; configured Origin header | Sign in |
| POST | `/auth/refresh` | Refresh cookie; configured Origin header | Rotate refresh token |
| POST | `/auth/logout` | Authenticated; configured Origin header | Revoke session |
| GET | `/auth/me` | Authenticated | Current account |
| GET | `/patients/{id}/record` | Own patient or assigned doctor with active care and CARE consent | Read clinical record |
| PUT | `/patients/{id}/consent` | Patient owning record | Grant or revoke consent |
| GET | `/audit` | ADMIN | List audit metadata |
| POST | `/patients` | RECEPTIONIST | Register patient |
| GET | `/patients` | RECEPTIONIST | Search patients |
| GET | `/patients/{id}` | RECEPTIONIST or own PATIENT | Read profile |
| PATCH | `/patients/{id}` | RECEPTIONIST or own PATIENT | Update patient names |
| GET | `/departments` | Authenticated | List departments |
| GET | `/staff` | ADMIN | List staff |
| GET | `/providers` | Authenticated | List providers |
| POST | `/departments` | ADMIN | Create department |
| PATCH | `/departments/{id}` | ADMIN | Update department |
| POST | `/staff` | ADMIN | Create staff account |
| PATCH | `/staff/{id}` | ADMIN | Update staff profile |
| GET | `/providers/{id}/schedules` | Authenticated | List provider availability |
| POST | `/providers/{id}/schedules` | ADMIN or doctor owning schedule | Create availability |
| POST | `/appointments` | RECEPTIONIST or own PATIENT | Book appointment |
| GET | `/appointments` | RECEPTIONIST, own PATIENT, assigned DOCTOR | List appointments |
| GET | `/appointments/{id}` | RECEPTIONIST, own PATIENT, assigned DOCTOR | Read appointment |
| PATCH | `/appointments/{id}/reschedule` | RECEPTIONIST or own PATIENT | Reschedule appointment |
| PATCH | `/appointments/{id}/status` | RECEPTIONIST or own PATIENT, transition policy applies | Change appointment status |
| POST | `/waiting-list` | RECEPTIONIST or own PATIENT | Join waiting list |
| GET | `/waiting-list` | RECEPTIONIST, own PATIENT, assigned DOCTOR | List open waiting entries |
| POST | `/appointments/{id}/encounter` | Assigned doctor with active appointment and CARE consent | Start encounter |
| GET | `/encounters/{id}` | Own patient or Assigned doctor with active appointment and CARE consent | Read encounter |
| PATCH | `/encounters/{id}/notes` | Assigned doctor with active appointment and CARE consent | Update notes |
| POST | `/encounters/{id}/diagnoses` | Assigned doctor with active appointment and CARE consent | Record synthetic diagnosis |
| GET | `/encounters/{id}/diagnoses` | Own patient or Assigned doctor with active appointment and CARE consent | List diagnoses |
| POST | `/encounters/{id}/medications` | Assigned doctor with active appointment and CARE consent | Create synthetic medication order |
| GET | `/encounters/{id}/medications` | Own patient or Assigned doctor with active appointment and CARE consent | List medication orders |
| PATCH | `/encounters/{id}/medications/{orderId}/status` | Assigned doctor with active appointment and CARE consent | Change medication status |
| POST | `/encounters/{id}/close` | Assigned doctor with active appointment and CARE consent | Close encounter |
| POST | `/encounters/{id}/lab-orders` | Assigned doctor with active appointment and CARE consent | Request synthetic laboratory test |
| GET | `/encounters/{id}/lab-orders` | Own patient or Assigned doctor with active appointment and CARE consent | List orders and completed results |
| GET | `/lab/queue` | LAB_TECHNICIAN; valid consent | List laboratory queue |
| POST | `/encounters/{id}/lab-orders/{orderId}/claim` | LAB_TECHNICIAN; valid consent | Claim lab order |
| POST | `/encounters/{id}/lab-orders/{orderId}/result` | Assigned LAB_TECHNICIAN; valid consent | Submit synthetic result |
| POST | `/encounters/{id}/lab-orders/{orderId}/cancel` | Assigned doctor with active appointment and CARE consent | Cancel unclaimed lab order |
| POST | `/invoices` | BILLING_OFFICER | Create invoice |
| GET | `/invoices` | BILLING_OFFICER or own PATIENT (non-draft) | List invoices |
| GET | `/invoices/{id}` | BILLING_OFFICER or own PATIENT (non-draft) | Read invoice |
| PATCH | `/invoices/{id}/status` | BILLING_OFFICER | Change invoice status |
| GET | `/analytics/operations` | ADMIN | Operational analytics |
| POST | `/appointments/{id}/fhir-exchange` | Assigned DOCTOR, active appointment, RECORD_EXCHANGE consent | Exchange synthetic FHIR bundle |
| POST | `/appointments/{id}/notifications` | RECEPTIONIST or own PATIENT; BOOKED appointment | Queue notification |
| GET | `/notifications/{id}` | Requester or ADMIN | Read notification receipt |
| POST | `/notifications/{id}/retry` | ADMIN | Retry notification |
| POST | `/notifications/webhook` | Private worker only; blocked by Nginx | Internal signed acknowledgement |
| GET | `/health` | Anonymous | Liveness |
| GET | `/ready` | Anonymous | Readiness |
| GET | `/` | Anonymous | API version |
