# Phase 14 — Assessment 13: Healthcare API documentation

Objective: document patient, provider, appointment, encounter, lab, billing, consent and FHIR exchange endpoints with examples and error definitions.

Deliverables are the OpenAPI 3.0.3 contract, local Swagger UI setup, Postman collection and two environment templates, API route inventory, architecture diagrams and contract tests. No application dependencies, database migrations or production routes are changed. See `docs/api/README.md` for setup and workflow demonstration.

Acceptance evidence should include the static contract test output, the live smoke result, a screenshot of Swagger UI with authentication cleared, and redacted Postman requests demonstrating a success, invalid input, unauthorized access and a conflict or dependency failure. Use previous Phase 12 tests for clinical authorization, race conditions and workflow correctness. Only claim tests that were actually run and passed. Source code and documentation should be committed with meaningful history.

Known limitations: the specification is manually maintained and describes the supplied source snapshots; custom local route changes require manual reconciliation. It is not a clinical compliance certificate. The local Swagger assets are fetched during setup, not included in this ZIP. Public deployment of the docs explorer is out of scope. The Phase 13 audit and Phase 12 test corrections must still be confirmed before final release.
