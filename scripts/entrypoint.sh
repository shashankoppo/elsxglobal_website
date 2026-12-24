#!/bin/sh
set -e

echo "================================================================="
echo " Starting ELSxGlobal / VaultHost Production Container"
echo " Time: $(date -u)"
echo " Environment: ${NODE_ENV:-production} | Port: ${PORT:-80}"
echo " MIGRATIONS_STRICT: ${MIGRATIONS_STRICT:-true}"
echo "================================================================="

# 0. Self-heal runtime environment secrets (JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY, etc.)
if [ -f "/app/scripts/bootstrap-env.mjs" ]; then
  if node /app/scripts/bootstrap-env.mjs /tmp/.elsx-runtime-env; then
    if [ -f "/tmp/.elsx-runtime-env" ]; then
      set -a
      # shellcheck disable=SC1091
      . /tmp/.elsx-runtime-env
      set +a
      rm -f /tmp/.elsx-runtime-env
    fi
  else
    echo "==> [WARN] bootstrap-env.mjs failed; continuing with container environment."
  fi
fi

# 1. Run automatic Supabase database migrations
echo "==> Step 1: Checking and applying Supabase database migrations..."
if [ "${SKIP_MIGRATIONS:-false}" = "true" ]; then
  echo "==> [FATAL] SKIP_MIGRATIONS=true is refused. Migrations must run on every boot."
  exit 1
elif [ -f "/app/scripts/migrate.mjs" ]; then
  if node /app/scripts/migrate.mjs; then
    echo "==> [OK] Migrations applied successfully."
  else
    EXIT_CODE=$?
    echo "==> [FATAL] Migration runner exited with code $EXIT_CODE. Aborting startup."
    echo "==> Fix the migration issue and redeploy. Container will restart."
    exit $EXIT_CODE
  fi
else
  echo "==> [FATAL] /app/scripts/migrate.mjs not found. Refusing to start."
  exit 1
fi

# 2. Start Next.js production server
echo "==> Step 2: Launching Next.js application server on port ${PORT:-80}..."
if [ "$#" -gt 0 ]; then
  exec "$@"
elif [ -f "./node_modules/.bin/next" ]; then
  exec ./node_modules/.bin/next start -p ${PORT:-80} -H 0.0.0.0
else
  exec npx next start -p ${PORT:-80} -H 0.0.0.0
fi
