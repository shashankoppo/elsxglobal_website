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
  if [ -z "${POSTGRES_PASSWORD:-}" ]; then
    echo "[auth-init] FATAL: POSTGRES_PASSWORD is required."
    exit 1
  fi
  PG_PASS="${POSTGRES_PASSWORD}"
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

# Email codes need a mail host. Without one, confirming signup would lock every new account out.
# When SMTP_HOST / GOTRUE_SMTP_HOST is set, never autoconfirm — signup must enter the email code.
if [ -n "${GOTRUE_SMTP_HOST:-}" ] || [ -n "${SMTP_HOST:-}" ]; then
  echo "[auth-init] SMTP is set. New accounts must enter the 6-digit email code."
  export GOTRUE_MAILER_AUTOCONFIRM=false
elif [ "${ENABLE_EMAIL_AUTOCONFIRM}" = "true" ]; then
  echo "[auth-init] SMTP host is empty and ENABLE_EMAIL_AUTOCONFIRM=true. Signup stays auto-confirmed."
  export GOTRUE_MAILER_AUTOCONFIRM=true
else
  echo "[auth-init] SMTP host is empty. Email OTP cannot be delivered. Signup stays auto-confirmed."
  export GOTRUE_MAILER_AUTOCONFIRM=true
fi

exec "$@"
