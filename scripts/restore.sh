#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — Disaster Recovery / Restore (Docker + Coolify)
# ==============================================================================
# Usage: ./scripts/restore.sh [backup-file]
# ==============================================================================
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_lib.sh
source "$SCRIPT_DIR/_lib.sh"

ENV_FILE="$PROJECT_ROOT/.env"
BACKUP_DIR="${BACKUP_DIR:-/opt/elsxglobal/backups}"

load_env_file "$ENV_FILE"
DB_CONTAINER=$(find_container db || true)
[[ -n "$DB_CONTAINER" ]] || fail "Database container not found (checked supabase-db & Coolify db-*)."

CONTAINER_PASS=$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$DB_CONTAINER" 2>/dev/null | grep -m1 '^POSTGRES_PASSWORD=' | cut -d= -f2- || true)
PG_PASS="${CONTAINER_PASS:-${POSTGRES_PASSWORD:-}}"
if [[ -z "$PG_PASS" ]]; then
  echo "ERROR: POSTGRES_PASSWORD is required" >&2
  exit 1
fi

BACKUP_FILE="${1:-}"
if [[ -z "$BACKUP_FILE" ]]; then
  header "Available Backups"
  [[ -d "$BACKUP_DIR" ]] || fail "No backups directory found at $BACKUP_DIR."

  local_backups=()
  while IFS= read -r line; do
    local_backups+=("$line")
  done < <(find "$BACKUP_DIR" -name '*.dump' -printf '%T@ %p\n' | sort -rn | awk '{print $2}')

  [[ ${#local_backups[@]} -gt 0 ]] || fail "No backup files found in $BACKUP_DIR"

  for i in "${!local_backups[@]}"; do
    f="${local_backups[$i]}"
    sz=$(du -sh "$f" | awk '{print $1}')
    ts=$(stat -c '%y' "$f" 2>/dev/null | cut -c1-19 || echo "")
    log "  $(( i + 1 )). $(basename "$f") ($sz) — $ts"
  done

  echo ""
  echo -n "Enter number (or full path): "
  read -r selection
  if [[ "$selection" =~ ^[0-9]+$ ]] && (( selection >= 1 && selection <= ${#local_backups[@]} )); then
    BACKUP_FILE="${local_backups[$((selection - 1))]}"
  else
    BACKUP_FILE="$selection"
  fi
fi

[[ -f "$BACKUP_FILE" ]] || fail "Backup file not found: $BACKUP_FILE"

MANIFEST="${BACKUP_FILE%.dump}.json"
header "Backup Details"
if [[ -f "$MANIFEST" ]]; then
  cat "$MANIFEST"
  echo ""
else
  log "  File: $(basename "$BACKUP_FILE") ($(du -sh "$BACKUP_FILE" | awk '{print $1}'))"
fi

echo ""
warn "⚠  WARNING: THIS WILL OVERWRITE THE CURRENT DATABASE ($DB_CONTAINER) ⚠"
echo -n "Type 'RESTORE' (all caps) to confirm: "
read -r confirm1
[[ "$confirm1" == "RESTORE" ]] || { log "${YELLOW}Restore cancelled.${NC}"; exit 0; }

echo -n "Type the backup filename to confirm ($(basename "$BACKUP_FILE")): "
read -r confirm2
[[ "$confirm2" == "$(basename "$BACKUP_FILE")" ]] || { log "${YELLOW}Restore cancelled.${NC}"; exit 0; }

info "Creating pre-restore safety backup..."
bash "$SCRIPT_DIR/backup.sh" "pre-restore-$(date -u +%Y%m%d%H%M%S)" \
  && ok "Safety backup created" \
  || warn "Safety backup failed (continuing)"

header "Starting Restore"
info "Stopping dependent app/API containers..."
for svc in app auth rest storage meta studio api-gw; do
  c=$(find_container "$svc" || true)
  [[ -n "$c" ]] && docker stop --timeout=15 "$c" >/dev/null 2>&1 || true
done

info "Restoring database from: $(basename "$BACKUP_FILE")"
cat "$BACKUP_FILE" | docker exec -i -e PGPASSWORD="$PG_PASS" "$DB_CONTAINER" \
  pg_restore -U postgres -d postgres --clean --if-exists -v 2>&1 | \
  grep -v "^pg_restore:" | tail -20 || true
ok "Database restore stream finished"

info "Starting containers back up..."
for svc in auth rest meta storage studio api-gw app; do
  c=$(find_container "$svc" || true)
  [[ -n "$c" ]] && docker start "$c" >/dev/null 2>&1 || true
done

APP_C=$(find_container app || true)
if [[ -n "$APP_C" ]]; then
  info "Waiting for $APP_C to pass /api/health..."
  for i in $(seq 1 30); do
    code=$(docker exec "$APP_C" curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://localhost:80/api/health 2>/dev/null || echo "000")
    [[ "$code" == "200" ]] && break
    sleep 4
  done
fi

ok "Restore complete! Run ./scripts/manage.sh health to verify."
