#!/usr/bin/env bash
set -euo pipefail

script_dir="$(dirname "$(realpath "${BASH_SOURCE[0]}")")"
project_root="$(dirname "$script_dir")"
container_name="codearena-task3-grants-${RANDOM}-${RANDOM}"

cleanup() {
  docker stop "$container_name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

run_sql() {
  docker exec -i "$container_name" psql \
    --username postgres \
    --dbname codearena \
    --set ON_ERROR_STOP=1 \
    --file=-
}

printf 'Starting an isolated PostgreSQL 17 test database...\n'
docker run \
  --rm \
  --detach \
  --name "$container_name" \
  --publish 127.0.0.1::5432 \
  --env POSTGRES_HOST_AUTH_METHOD=trust \
  --env POSTGRES_DB=codearena \
  postgres:17 >/dev/null

ready=0
for _ in {1..60}; do
  # pg_isready can succeed during the image's temporary initialization server,
  # before POSTGRES_DB has been created. Verify an actual connection instead.
  if docker exec "$container_name" psql --username postgres --dbname codearena \
    --tuples-only --no-align --command 'SELECT 1' >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done

if [[ "$ready" -ne 1 ]]; then
  printf 'PostgreSQL test container did not become ready.\n' >&2
  exit 1
fi

export TEST_POSTGRES_CONTAINER="$container_name"
run_sql < "$project_root/supabase/tests/task_3_auth_stub.sql"

for migration in "$project_root"/supabase/migrations/*.sql; do
  if [[ "$(basename "$migration")" == "20261129000000_explicit_task_3_grants.sql" ]]; then
    printf '\nSeeding deliberately broad table and column privileges before %s...\n' "$(basename "$migration")"
    run_sql < "$project_root/supabase/tests/task_3_seed_legacy_grants.sql"

    node "$project_root/scripts/test-public-grant-inventory.js"

    printf '\nAttempting the actual migration with the parent-role privilege still present...\n'
    set +e
    migration_output="$(run_sql < "$migration" 2>&1)"
    migration_status=$?
    set -e

    if [[ "$migration_status" -eq 0
      || "$migration_output" != *"TASK3_INHERITED_PRIVILEGE_BLOCKER"*
      || "$migration_output" != *"authenticated"*
      || "$migration_output" != *"created_by_email"*
      || "$migration_output" != *"task3_leaky_reader"* ]]; then
      printf '%s\n' "$migration_output" >&2
      printf 'Expected the migration to reject the inherited authenticated email privilege before state changes committed.\n' >&2
      exit 1
    fi

    printf '%s\n' "$migration_output"
    printf 'PASS: The actual migration rejected the inherited authenticated email grant.\n'
    run_sql < "$project_root/supabase/tests/task_3_assert_migration_rollback.sql"
    printf 'PASS: Rollback preserved all seeded privileges, including the parent-role email grant and membership.\n'
    run_sql < "$project_root/supabase/tests/task_3_targeted_remediation.sql"
    printf 'PASS: Applied scoped parent-role remediation without removing membership.\n'
  fi

  printf 'Applying %s\n' "$(basename "$migration")"
  run_sql < "$migration"
done

printf '\nValidating explicit grants and participant RLS with real database roles...\n'
run_sql < "$project_root/supabase/tests/task_3_explicit_grants.sql"
printf 'Verifying a registered participant cannot delete a creator question...\n'
{ printf '%s\n' 'BEGIN;'; cat "$project_root/supabase/tests/task_3_registered_delete.sql"; printf '%s\n' 'ROLLBACK;'; } | run_sql
printf 'Checking that an open question DELETE policy is detected...\n'
set +e
mutation_output="$(
  { printf '%s\n' 'BEGIN;' 'CREATE POLICY task3_ci_open_delete ON public.contest_questions FOR DELETE TO authenticated USING (true);';
    cat "$project_root/supabase/tests/task_3_registered_delete.sql";
    printf '%s\n' 'ROLLBACK;'; } | run_sql 2>&1
)"
mutation_status=$?
set -e
if [[ "$mutation_status" -eq 0 || "$mutation_output" != *'Registered participant cannot delete a creator question'* ]]; then
  printf '%s\n' "$mutation_output" >&2
  printf 'Expected the registered-participant DELETE assertion to reject the open policy.\n' >&2
  exit 1
fi
printf 'PASS: An open DELETE policy was caught; its transaction rolled back.\n'

printf '\nTable and public-column privilege inventory (read-only):\n'
run_sql < "$project_root/supabase/tests/current_public_grants.sql"

printf '\nRole membership inventory (read-only):\n'
run_sql < "$project_root/supabase/tests/current_role_memberships.sql"

printf '\nIsolated PostgreSQL verification complete. The disposable container is stopped automatically. No Supabase database was reset.\n'
