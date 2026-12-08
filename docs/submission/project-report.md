# MediCore — Final project report (draft)

Prince Pandey | Educational technical assessment

## Objective
Build a full-stack hospital operations sandbox with safe appointment scheduling, consent-aware clinical records, lab result association, billing, reporting and interoperability. All records are synthetic.

## Architecture
Next.js and TanStack Query provide role-based views. The same-origin API bridge forwards requests to Express, which enforces session, role, ownership and consent checks. Prisma and PostgreSQL enforce persisted relationships and transactions. Redis/BullMQ handles retryable notifications. FastAPI validates and calculates aggregate operational reports. Nginx is the public gateway; internal services remain on the Docker network. See `docs/architecture/api-contracts.md` for diagrams and `docs/PROJECT.md` for setup.

## Implementation
The repository contains the seven role workspaces, appointment and encounter workflows, lab order/result handling, simulated invoices, clinical record auditing, CSV/JSON processing, operational analytics, FHIR sandbox and notification worker. OpenAPI and Postman describe the REST contract. Docker Compose and GitHub Actions provide repeatable build/test configuration. Deployment scripts support a separate demo database, HTTPS tunnel and isolated restore testing.

## Verification and evidence
Complete this section from actual execution: unit test counts, integration report, browser results, CI URLs and security scans, API smoke tests, live URL and restore result. Attach the completed incident simulation report for the five required scenarios. No result in this draft is a claim that the final release passed.

## Limitations
Synthetic data only, mock integrations, manual pricing and simulated payments. Temporary HTTPS tunnel depends on the host and is not permanent cloud infrastructure. No clinical recommendations, real records or compliance certification. Record unresolved defects and any unmet requirements before submission.

## Submission links
Repository: https://github.com/PrincePandey31/MediCore

Live URL: [pending verification]

Recording: [pending]

Commit: [pending]
