#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${MEDICORE_ENV_FILE:?Set the environment file path}"
project="${MEDICORE_COMPOSE_PROJECT:-medicore-container}"
c=(docker compose -p "$project" --env-file "$MEDICORE_ENV_FILE" -f deploy/compose.container.yml)
file_port=$(sed -n 's/^MEDICORE_HTTP_PORT=//p' "$MEDICORE_ENV_FILE" | tr -d '\r')
port="${MEDICORE_HTTP_PORT:-${file_port:-8180}}"
[[ "$port" =~ ^[0-9]+$ ]]
base="http://localhost:$port"
for s in postgres redis api web analytics fhir worker gateway; do
  id=$("${c[@]}" ps -q "$s")
  [[ -n "$id" && $(docker inspect --format '{{.State.Health.Status}}' "$id") == healthy ]]
  if [[ "$s" != gateway ]]; then [[ -z $(docker port "$id") ]]; fi
  echo "PASS: $s healthy"
done
id=$("${c[@]}" ps -a -q migrate)
[[ $(docker inspect --format '{{.State.Status}}:{{.State.ExitCode}}' "$id") == exited:0 ]]
curl --fail --silent --show-error "$base/health" | grep -q '"status":"healthy"'
curl --fail --silent --show-error "$base/ready" | grep -q '"status":"ready"'
home=$(curl --fail --silent --show-error "$base/")
[[ "$home" == *MediCore* ]]
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$base/api/v1/auth/me") == 401 ]]
[[ $(curl -sS -o /dev/null -w '%{http_code}' -X POST "$base/api/v1/notifications/webhook") == 404 ]]
echo 'Phase 13 container smoke checks passed.'
