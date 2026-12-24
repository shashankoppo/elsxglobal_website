#!/bin/sh
set -e

BB="/usr/local/bin/busybox"

# 1. Self-heal PGRST_JWT_SECRET if unset, placeholder, or < 32 chars (prevents PostgREST FatalError)
RAW_JWT="${PGRST_JWT_SECRET:-}"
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
  PG_PASS="${PGPASSWORD:-${POSTGRES_PASSWORD:-}}"
  if [ -z "$PG_PASS" ]; then
    echo "[rest-init] FATAL: POSTGRES_PASSWORD is required."
    exit 1
  fi
  DERIVED_JWT=$(printf 'elsxglobal:jwt:v1:%s' "$PG_PASS" | "$BB" sha256sum | "$BB" awk '{print $1}')
  export PGRST_JWT_SECRET="$DERIVED_JWT"
  echo "[rest-init] PGRST_JWT_SECRET was missing or <32 chars — derived 64-hex secret from POSTGRES_PASSWORD."
fi

# 2. Wait cleanly for db:5432 TCP readiness (up to 60s)
TRIES=0
while [ "$TRIES" -lt 30 ]; do
  if "$BB" nc -z db 5432 >/dev/null 2>&1; then
    break
  fi
  TRIES=$((TRIES + 1))
  "$BB" sleep 2
done

exec "$@"
