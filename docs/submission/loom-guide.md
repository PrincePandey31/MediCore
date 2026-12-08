# Five-minute MediCore demonstration

Prepare synthetic records, a current HTTPS URL, separate role sessions and actual test output before recording. Never show passwords, access tokens, full environment files or backup contents. Use cuts between roles if needed. Only describe checks as successful when the actual evidence supports them.

| Time | Show and explain |
|---|---|
| 0:00–0:30 | Project introduction, stack, public URL and educational synthetic-data scope |
| 0:30–1:15 | Receptionist patient registration and appointment; explain overlapping-booking constraint |
| 1:15–2:15 | Patient consent, doctor encounter and lab order, technician claim/result; explain role and ownership checks |
| 2:15–2:55 | Billing officer invoice and simulated payment, patient view |
| 2:55–3:30 | Admin operational analytics and audit metadata, FHIR mock and notification receipt |
| 3:30–4:20 | GitHub CI, Docker status, Swagger/Postman and actual incident report |
| 4:20–5:00 | HTTPS probe and backup restore evidence, limitations and repository/submission links |

Suggested introduction: “Hi, I am Prince Pandey. MediCore is my educational hospital operations capstone. It uses a Next.js portal, Express REST APIs, PostgreSQL, Redis and Python FastAPI. I will demonstrate a synthetic patient workflow and the controls that protect records and prevent conflicting appointments.”

Suggested conclusion: “The project separates clinical permissions, billing, analytics and background processing. The integrations are sandboxed, payments and notifications are simulated, and the live demo is not a production hospital deployment. The repository includes setup instructions, automated tests, API contracts and the incident report.”
