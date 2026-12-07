# Implementation roadmap

The handbook has 15 assessments. The development order below groups dependent features into 16 phases. Phase numbers are not assessment numbers.

| Phase | Work | Assessment |
| --- | --- | --- |
| 01 | Foundation and service boundaries | Foundation |
| 02 | PostgreSQL, Redis, Prisma and clinical schema | 03 |
| 03 | Sessions, RBAC, record authorization, consent and audit | 04 |
| 04 | Patient, staff and department APIs | 02 |
| 05 | Provider availability, appointment conflicts, waiting lists | 02, 07 |
| 06 | Encounters, diagnoses and prescriptions | 02, 07 |
| 07 | Lab orders, results and billing | 02, 07 |
| 08 | Role-based frontend | 01 |
| 09 | Python clinical data processing | 05 |
| 10 | FastAPI operational analytics | 06 |
| 11 | FHIR exchange and sandbox notifications | 08 |
| 12 | Privacy and workflow testing | 12 |
| 13 | Docker, Git reviews and CI/CD | 09, 10, 11 |
| 14 | OpenAPI and Postman | 13 |
| 15 | Secure deployment, backup and monitoring | 14 |
| 16 | Incident simulation and submission | 15 |

Every phase needs working code, tests, documentation and real evidence. A local FHIR mock or sandbox integration must be marked as such. The capstone acceptance gates are overlapping appointments, unauthorized record access, consent and auditing. Nothing in this roadmap is evidence of completion by itself.
