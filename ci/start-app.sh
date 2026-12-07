#!/usr/bin/env bash
# Starts the NEW application from the build (npm run build first) on a fresh database, and waits until it answers.
# Splittable: several copies run side by side (CI shards, a local run beside a dev server, ci/find-culprit.sh).
#   APP_PORT      port to listen on (default 3000); the new target's address is http://localhost:$APP_PORT
#   DB_NAME       database to create fresh on the server at DB_SERVER_URL (default seminars_e2e)
#   DB_SERVER_URL a connection to the database server (default: the local compose.dev.yml server)
#   APP_PIDFILE   if set, the process id of the application is appended to it (stop it by that id only)
#   APP_LOG       where the application's output goes (default: reports/app-$APP_PORT.log)
# The configuration is the E2E one (docs/system-design.md A15): test routes on, mail without TLS to the local catcher,
# the E2E sign-in limit, and legacy's sample data loaded (the seeded accounts and seminars the parity suite uses,
# e2e/README.md).
set -euo pipefail
cd "$(dirname "$0")/.."

APP_PORT="${APP_PORT:-3000}"
DB_NAME="${DB_NAME:-seminars_e2e}"
DB_SERVER_URL="${DB_SERVER_URL:-postgres://seminars:seminars-local-only@localhost:55432/postgres}"
APP_LOG="${APP_LOG:-reports/app-$APP_PORT.log}"
mkdir -p "$(dirname "$APP_LOG")"

[[ "$DB_NAME" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "DB_NAME must be a plain identifier" >&2; exit 2; }
psql_admin() { node --input-type=module -e "
  import pg from 'pg';
  const c = new pg.Client({ connectionString: process.argv[1] });
  await c.connect(); await c.query(process.argv[2]); await c.end();" "$DB_SERVER_URL" "$1"; }
psql_admin "DROP DATABASE IF EXISTS $DB_NAME WITH (FORCE)"
psql_admin "CREATE DATABASE $DB_NAME"

base="${DB_SERVER_URL%/*}"
export DATABASE_URL="$base/$DB_NAME"
export SESSION_SECRET="${SESSION_SECRET:-e2e-only-session-secret-0123456789abcdef}"
export SITE_URL="http://localhost:$APP_PORT/"
export SMTP_HOST="${SMTP_HOST:-localhost}" SMTP_PORT="${SMTP_PORT:-51025}" SMTP_REQUIRE_TLS=false
export TEST_ROUTES=on
# The E2E sign-in limit (DR-10): the suite's failed sign-ins all come from one address; only E2E runs raise the figure.
export SIGNIN_ADDRESS_LIMIT="${SIGNIN_ADDRESS_LIMIT:-1000}"
export PORT="$APP_PORT" NODE_ENV=production

{ node --import tsx scripts/migrate.ts && ALLOW_SAMPLE_DATA=yes node --import tsx scripts/sample-data.ts; } > "$APP_LOG.migrate" 2>&1 \
  || { cat "$APP_LOG.migrate" >&2; exit 1; }

node --import tsx server/main.ts > "$APP_LOG" 2>&1 &
pid=$!
[[ -n "${APP_PIDFILE:-}" ]] && echo "$pid" >> "$APP_PIDFILE"

for _ in $(seq 1 60); do
  if curl -fs -o /dev/null "http://localhost:$APP_PORT/sign-in"; then echo "app up on port $APP_PORT (pid $pid, database $DB_NAME)"; exit 0; fi
  kill -0 "$pid" 2>/dev/null || { echo "the application exited:" >&2; cat "$APP_LOG" >&2; exit 1; }
  sleep 0.5
done
echo "the application did not answer within 30 s:" >&2; cat "$APP_LOG" >&2; exit 1
