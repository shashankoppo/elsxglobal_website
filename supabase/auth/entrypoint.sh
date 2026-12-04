#!/bin/sh
set -e

# 1. Self-heal GOTRUE_JWT_SECRET if unset, placeholder, or < 32 chars (PostgREST/GoTrue minimum)
RAW_JWT="${GOTRUE_JWT_SECRET:-}"
JWT_LEN=${#RAW_JWT}
case "$RAW_JWT" in
  *placeholder*|*CHANGE_ME*|"")
    NEED_DERIVE=1
    ;;
  *)
    if [ "$JWT_LEN" -lt 32 ]; then
      NEED_DERIVE=1
    else
      NEED_DERIVE=0
    fi
    ;;
esac

if [ "$NEED_DERIVE" -eq 1 ]; then
  PG_PASS="${POSTGRES_PASSWORD:-postgres_standalone_pwd_2026}"
  DERIVED_JWT=$(printf 'elsxglobal:jwt:v1:%s' "$PG_PASS" | sha256sum | awk '{print $1}')
  export GOTRUE_JWT_SECRET="$DERIVED_JWT"
  echo "[auth-init] GOTRUE_JWT_SECRET was missing or <32 chars — derived 64-hex secret from POSTGRES_PASSWORD."
fi

# 2. Wait patiently for db:5432 TCP readiness (up to 60s) so GoTrue never crash-loops on cold boot
TRIES=0
while [ "$TRIES" -lt 30 ]; do
  if nc -z db 5432 >/dev/null 2>&1; then
    break
  fi
  TRIES=$((TRIES + 1))
  sleep 2
done

exec "$@"
