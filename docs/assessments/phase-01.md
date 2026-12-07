# Phase 01 — foundation

## Goal

Start all three services locally and establish predictable project boundaries before designing clinical records. This is preparation for the mandatory assessments rather than an assessment completion claim.

## Checks

- API health, process readiness and versioned entry point return 200.
- An unknown API route returns a safe 404 with a request ID.
- Malformed JSON returns 400 without parser internals.
- Invalid environment values prevent startup.
- Browser status reflects whether the API is reachable.
- Analytics health and readiness return 200.

## Evidence to collect

Run the checks in README.md. Save real output of the API tests, TypeScript build and pytest under `docs/evidence/` and take a screenshot of the web page after checking the API. Stop the API and check again to demonstrate the offline state. Do not mark a check as passed until it has actually run.

## Not implemented

Clinical data, database migrations, authorization, role dashboards, queues, FHIR, deployment and operational incident simulations belong to later phases.
