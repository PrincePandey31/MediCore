#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export DATABASE_URL='postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public'
export REDIS_URL='redis://127.0.0.1:56482'
export MEDICORE_PHASE12=isolated
project="medicore-ci-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
c=(docker compose -p "$project" -f deploy/compose.test.yml -f deploy/compose.phase12.yml)
cleanup() { "${c[@]}" down -v; }
trap cleanup EXIT
# Run only in a clean CI environment; never take ownership of another test stack.
if [[ "${GITHUB_ACTIONS:-}" != true ]]; then echo 'This script is for isolated GitHub-hosted CI only.'; trap - EXIT; exit 1; fi
for task in test:db test:security test:registry test:appointments test:encounters test:lab-billing test:analytics test:integrations; do
  "${c[@]}" up -d --wait
  npm run db:migrate -w @medicore/api
  npm run "$task" -w @medicore/api
  cleanup
done
"${c[@]}" up -d --wait
npm run db:migrate -w @medicore/api
npm exec --offline -w @medicore/api -- tsx tests/capstone.integration.ts
"${c[@]}" stop postgres
npm exec --offline -w @medicore/api -- tsx tests/outage.integration.ts down
"${c[@]}" up -d --wait
npm exec --offline -w @medicore/api -- tsx tests/outage.integration.ts up
