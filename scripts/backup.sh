#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — Automated Backup System (Docker + Coolify compatible)
# ==============================================================================
# Usage: ./scripts/backup.sh [NAME]
# Exit codes: 0=success, 1=dump_failed
# ==============================================================================
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_lib.sh
source "$SCRIPT_DIR/_lib.sh"

ENV_FILE="$PROJECT_ROOT/.env"
LOG_DIR="${LOG_DIR:-/var/log/elsxglobal}"
BACKUP_DIR="${BACKUP_DIR:-/opt/elsxglobal/backups}"
BACKUP_LOG="$LOG_DIR/backup.log"

load_env_file "$ENV_FILE"

DB_CONTAINER=$(find_container db || true)
[[ -n "$DB_CONTAINER" ]] || { echo "ERROR: Database container not found (checked supabase-db & Coolify db-*)." >&2; exit 1; }

# Prefer password from running DB container env (works in Coolify where .env is inside /artifacts)
CONTAINER_PASS=$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$DB_CONTAINER" 2>/dev/null | grep -m1 '^POSTGRES_PASSWORD=' | cut -d= -f2- || true)
PG_PASS="${CONTAINER_PASS:-${POSTGRES_PASSWORD:-}}"
if [[ -z "$PG_PASS" ]]; then
  echo "ERROR: POSTGRES_PASSWORD is required" >&2
  exit 1
fi

KEEP="${BACKUP_KEEP_COUNT:-30}"
NAME="${1:-nightly}"
NAME="${NAME#--name=}"
TIMESTAMP=$(date -u '+%Y-%m-%d_%H-%M-%S')
FILENAME="${TIMESTAMP}_${NAME}.dump"
FILEPATH="$BACKUP_DIR/$FILENAME"

_log() { echo "[$(date -u '+%Y-%m-%d %H:%M:%S UTC')] $*" | tee -a "$BACKUP_LOG"; }

mkdir -p "$BACKUP_DIR" "$LOG_DIR"
_log "=== Backup started: $FILENAME (container=$DB_CONTAINER) ==="

if ! docker exec -e PGPASSWORD="$PG_PASS" "$DB_CONTAINER" pg_dump -U postgres -d postgres -Fc > "$FILEPATH" 2>>"$BACKUP_LOG"; then
  _log "ERROR: pg_dump failed"
  rm -f "$FILEPATH"
  exit 1
fi

if [[ ! -s "$FILEPATH" ]]; then
  _log "ERROR: Backup file is empty"
  rm -f "$FILEPATH"
  exit 1
fi

CHECKSUM=$(sha256sum "$FILEPATH" | awk '{print $1}')
SIZE_BYTES=$(stat -c%s "$FILEPATH" 2>/dev/null || stat -f%z "$FILEPATH" 2>/dev/null || echo "0")
SIZE_HUMAN=$(du -sh "$FILEPATH" | awk '{print $1}')

MANIFEST_FILE="${FILEPATH%.dump}.json"
PG_VERSION=$(docker exec "$DB_CONTAINER" psql -U postgres -tAc 'SELECT version()' 2>/dev/null | head -1 || echo 'unknown')
MIGRATION_COUNT=$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -tAc \
  "SELECT COUNT(*) FROM public._supabase_migrations;" 2>/dev/null | tr -d ' ' || echo "0")

cat > "$MANIFEST_FILE" <<EOF
{
  "timestamp": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')",
  "filename": "$FILENAME",
  "container": "$DB_CONTAINER",
  "size_bytes": $SIZE_BYTES,
  "size_human": "$SIZE_HUMAN",
  "checksum_sha256": "$CHECKSUM",
  "migration_count": "$MIGRATION_COUNT",
  "postgres_version": "$(echo "$PG_VERSION" | head -c 80)",
  "name": "$NAME",
  "host": "$(hostname -f 2>/dev/null || hostname)"
}
EOF

_log "Backup complete: $FILENAME ($SIZE_HUMAN) SHA256: $CHECKSUM"

S3_BUCKET="${BACKUP_S3_BUCKET:-}"
if [[ -n "$S3_BUCKET" ]] && command -v aws >/dev/null 2>&1; then
  _log "Uploading to S3: $S3_BUCKET/$FILENAME..."
  if aws s3 cp "$FILEPATH" "$S3_BUCKET/$FILENAME" && aws s3 cp "$MANIFEST_FILE" "$S3_BUCKET/${FILENAME%.dump}.json"; then
    _log "S3 upload successful"
  else
    _log "ERROR: S3 upload failed"
    exit 3
  fi
fi

COUNT=$(find "$BACKUP_DIR" -name '*.dump' | wc -l)
if [[ $COUNT -gt $KEEP ]]; then
  _log "Rotating old backups (keeping $KEEP, found $COUNT)..."
  find "$BACKUP_DIR" -name '*.dump' -printf '%T@ %p\n' | sort -n | \
    head -n $((COUNT - KEEP)) | awk '{print $2}' | while read -r old; do
      rm -f "$old" "${old%.dump}.json"
      _log "Deleted: $(basename "$old")"
    done
fi

_log "=== Backup complete ==="
exit 0
