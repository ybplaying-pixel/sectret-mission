#!/usr/bin/env bash
# Recreate the local test database: Supabase shim + all migrations.
# Only for local development/testing with plain PostgreSQL.
set -euo pipefail
cd "$(dirname "$0")/.."

PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-54322}"
PGUSER="${PGUSER:-postgres}"
DB="${LOCAL_DB:-secret_mission}"
export PGHOST PGPORT PGUSER

psql -q -d postgres -v ON_ERROR_STOP=1 -c "drop database if exists ${DB} with (force)" -c "create database ${DB}"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/local/00_supabase_shim.sql
for f in supabase/migrations/*.sql; do
  echo "applying $f"
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f"
done
echo "database ${DB} ready"
