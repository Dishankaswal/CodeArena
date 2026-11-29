#!/usr/bin/env bash
set -euo pipefail

if [[ "${CODEARENA_ALLOW_LOCAL_RESET:-}" != "DELETE_TEST_DATA" ]]; then
  printf 'Refusing to reset the existing local Supabase database. This command deletes all of its data.\n' >&2
  printf 'If this is a disposable test database, use CODEARENA_ALLOW_LOCAL_RESET=DELETE_TEST_DATA npm run test:db:reset.\n' >&2
  exit 1
fi

printf 'Resetting the approved disposable Supabase database with reviewed migrations...\n'
SUPABASE_TELEMETRY_DISABLED=1 supabase db reset --yes --no-seed

status_output="$(SUPABASE_TELEMETRY_DISABLED=1 supabase status -o env)"
eval "$status_output"
export SUPABASE_TEST_URL="${API_URL:-http://127.0.0.1:54321}"
export SUPABASE_TEST_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-$ANON_KEY}"
export SUPABASE_TEST_SECRET_KEY="${SECRET_KEY:-$SERVICE_ROLE_KEY}"
: "${SUPABASE_TEST_PUBLISHABLE_KEY:?Local publishable key unavailable}"
: "${SUPABASE_TEST_SECRET_KEY:?Local secret key unavailable}"

SUPABASE_TELEMETRY_DISABLED=1 npm run test:db
