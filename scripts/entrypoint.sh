#!/bin/sh
set -e

echo "================================================================="
echo " Starting ELSxGlobal / VaultHost Production Container"
echo " Time: $(date -u)"
echo " Environment: ${NODE_ENV:-production} | Port: ${PORT:-80}"
echo " MIGRATIONS_STRICT: ${MIGRATIONS_STRICT:-false}"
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
  echo "==> [INFO] SKIP_MIGRATIONS=true — skipping migrations."
elif [ -f "/app/scripts/migrate.mjs" ]; then
  if node /app/scripts/migrate.mjs; then
    echo "==> [OK] Migrations applied successfully."
  else
    EXIT_CODE=$?
    if [ "${MIGRATIONS_STRICT:-false}" = "true" ]; then
      echo "==> [FATAL] Migration runner exited with code $EXIT_CODE. MIGRATIONS_STRICT=true — aborting."
      echo "==> Fix the migration issue and redeploy. Container will restart."
      exit $EXIT_CODE
    else
      echo "==> [WARN] Migration runner exited with code $EXIT_CODE. MIGRATIONS_STRICT=false — continuing."
      echo "==> Set MIGRATIONS_STRICT=true to treat migration failures as fatal."
    fi
  fi
else
  echo "==> [INFO] /app/scripts/migrate.mjs not found, skipping migrations."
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
