#!/usr/bin/env bash
# LOCAL DEVELOPMENT ONLY: start Postgres (if a local cluster exists), PostgREST and
# the gateway, and write .env.local pointing the app at them.
# Requires: PostgreSQL 16 binaries, the `postgrest` binary on PATH.
set -euo pipefail
cd "$(dirname "$0")/.."
SECRET="super-secret-jwt-token-with-at-least-32-characters-long"
DB="${LOCAL_DB:-secret_mission}"

if ! pg_isready -h 127.0.0.1 -p 54322 -q; then
  su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D ${PGDATA_DIR:-/var/lib/sm-pg/data} -o '-p 54322 -k /tmp' -l ${PGDATA_DIR:-/var/lib/sm-pg/data}/../log start" >/dev/null
fi

cat > /tmp/sm-postgrest.conf <<CONF
db-uri = "postgres://authenticator:authenticator@127.0.0.1:54322/${DB}"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "${SECRET}"
server-port = 3001
CONF
pkill -f "postgrest /tmp/sm-postgrest.conf" 2>/dev/null || true
pkill -f "scripts/local-gateway.mjs" 2>/dev/null || true
nohup postgrest /tmp/sm-postgrest.conf > /tmp/sm-postgrest.log 2>&1 &
nohup node scripts/local-gateway.mjs > /tmp/sm-gateway.log 2>&1 &

ANON=$(node -e '
const { SignJWT } = require("jose");
new SignJWT({ role: "anon" }).setProtectedHeader({ alg: "HS256", typ: "JWT" })
  .setIssuedAt().setExpirationTime("10y")
  .sign(new TextEncoder().encode(process.argv[1])).then(t => console.log(t));
' "$SECRET")
cat > .env.local <<ENV
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON}
NEXT_PUBLIC_DISABLE_REALTIME=1
ENV
sleep 1
echo "local stack running: gateway :54321, postgrest :3001, postgres :54322"
