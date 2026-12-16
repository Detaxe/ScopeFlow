#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;
SQL

sudo -u postgres psql -v ON_ERROR_STOP=1 -c "drop database if exists scopeflow_test;"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "create database scopeflow_test;"
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f scripts/auth-stub.sql
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261216180000_schema.sql
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261216180100_functions.sql
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261216180200_requests.sql
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261216180300_demo_and_grants.sql
sudo -u postgres psql -d scopeflow_test -v ON_ERROR_STOP=1 -f scripts/invariants.sql
echo "DB invariants passed"
