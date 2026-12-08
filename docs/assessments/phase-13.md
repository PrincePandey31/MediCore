# Phase 13 — Docker and change delivery

Covers assessments 09, 10 and 11. Install the package after Phase 12. The previous Phase 12 Redis failure must be fixed and retested; this package does not replace queue.ts or mark that suite passed.

## Local commands

From the repository root in PowerShell:

```powershell
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/phase13/setup-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/phase13/start.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/phase13/smoke.ps1
```

Optional local synthetic accounts: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/phase13/seed-local.ps1`. This uses the same demo role fixtures as Phase 03 but only with explicit local-container opt-in. It changes the password and revokes existing demo sessions, so do not run unnecessarily. Do not enable demo seeding on a release host.

Open http://localhost:8180 and check the login page; sign in with the locally seeded accounts if desired. This is a new empty database by default, not the existing development data.

## Git review

Open a pull request, verify the CI jobs, and require a genuine reviewer for migration and authorization changes. Configure a main-branch protection rule requiring `checks`, `dependency-scan`, and `staging-smoke`; block force pushes and require approval where supported. CODEOWNERS lists the initial maintainer, not proof of peer review. A solo repository cannot truthfully claim independent approval; use an actual collaborator or document the limitation.

## CI and release

CI runs Node/Python tests, TypeScript static checks, builds, fresh-database migration and integration suites, npm and pip dependency scans, and browser tests on a disposable staging deployment on a GitHub-hosted runner. Any failed check remains a failure. The manual release workflow reuses CI and runs only from main, using a dedicated self-hosted Linux runner and a GitHub environment named `production`. Configure required reviewers and restrict deployment branches in GitHub before enabling that runner. Do not attach a general-purpose self-hosted runner to this public repository: untrusted pull requests can change workflows. Use a dedicated isolated runner restricted to the trusted release workflow (where supported), or a private deployment repository. Environment protection availability depends on plan and repository visibility. The release job additionally requires an operator-created `/etc/medicore/release-enabled` file after Phase 15 security/backup checks. Do not create it yet. No actual cloud deployment or peer approval has been performed here.

## Evidence

Capture actual container state, migration exit code, gateway checks, smoke output, CI run URL, pull request review, and branch settings. Do not include secrets, clinical data or invented results.
