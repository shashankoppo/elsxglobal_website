#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — Master Management CLI
# ==============================================================================
# Compatible with: Debian, Ubuntu, Docker Compose v2, Coolify v4
# Usage: ./scripts/manage.sh <command> [options]
# ==============================================================================
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_lib.sh
source "$SCRIPT_DIR/_lib.sh"

COMPOSE="docker compose"
COMPOSE_FILE="$PROJECT_ROOT/docker-compose.yml"
ENV_FILE="$PROJECT_ROOT/.env"
LOG_DIR="${LOG_DIR:-/var/log/elsxglobal}"
BACKUP_DIR="${BACKUP_DIR:-/opt/elsxglobal/backups}"
AUDIT_LOG="$LOG_DIR/audit.log"

_audit() {
  mkdir -p "$LOG_DIR" 2>/dev/null || true
  echo "[$(date -u '+%Y-%m-%d %H:%M:%S UTC')] USER=${USER:-unknown} CMD=${1:-unknown} ARGS=${*:2}" \
    >> "$AUDIT_LOG" 2>/dev/null || true
}

_compose() {
  cd "$PROJECT_ROOT"
  local proj
  proj=$(detect_compose_project)
  if [[ "$proj" != "elsxglobal" ]] && is_coolify_host; then
    $COMPOSE --project-name "$proj" -f "$COMPOSE_FILE" "$@"
  else
    $COMPOSE -f "$COMPOSE_FILE" "$@"
  fi
}

cmd_status() {
  _audit status
  header "Service Status"
  local proj
  proj=$(detect_compose_project)
  docker ps -a --filter "label=com.docker.compose.project=${proj}" \
    --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
  echo ""
  info "Resource usage:"
  local ids
  ids=$(docker ps --filter "label=com.docker.compose.project=${proj}" -q 2>/dev/null || true)
  if [[ -n "$ids" ]]; then
    # shellcheck disable=SC2086
    docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" $ids
  fi
}

cmd_logs() {
  local service="${1:-}"
  local tail_n="${2:-100}"
  _audit logs "$service"
  if [[ -n "$service" ]]; then
    local c
    c=$(find_container "$service" || true)
    [[ -n "$c" ]] || fail "Container for service '$service' not found"
    docker logs -f --tail="$tail_n" "$c"
  else
    _compose logs -f --tail="$tail_n"
  fi
}

cmd_backup()  { _audit backup "${1:-manual}";  bash "$SCRIPT_DIR/backup.sh" "${1:-manual}"; }
cmd_restore() { _audit restore "${1:-}";       bash "$SCRIPT_DIR/restore.sh" "${1:-}"; }
cmd_health()  { _audit health "${1:-}";        bash "$SCRIPT_DIR/health-monitor.sh" "${@:-}"; }
cmd_autopilot() { _audit autopilot "$*";       bash "$SCRIPT_DIR/autopilot.sh" "$@"; }

cmd_migrate() {
  _audit migrate
  header "Database Migrations"
  local app_c
  app_c=$(find_container app || true)
  [[ -n "$app_c" ]] || fail "App container not found"
  docker exec "$app_c" node /app/scripts/migrate.mjs
}

cmd_shell() {
  local service="${1:-app}"
  _audit shell "$service"
  local c
  c=$(find_container "$service" || true)
  [[ -n "$c" ]] || fail "Container for '$service' not found"
  case "$service" in
    db)   docker exec -it "$c" psql -U postgres -d postgres ;;
    app)  docker exec -it "$c" /bin/bash ;;
    *)    docker exec -it "$c" /bin/sh ;;
  esac
}

cmd_psql() {
  local sql="${1:-}"
  _audit psql "$sql"
  local db_c
  db_c=$(find_container db || true)
  [[ -n "$db_c" ]] || fail "Database container not found"
  if [[ -n "$sql" ]]; then
    docker exec "$db_c" psql -U postgres -d postgres -c "$sql"
  else
    docker exec -it "$db_c" psql -U postgres -d postgres
  fi
}

cmd_deploy() {
  _audit deploy
  bash "$SCRIPT_DIR/autopilot.sh" --update "$@"
}

cmd_restart() {
  local service="${1:-}"
  _audit restart "$service"
  if [[ -n "$service" ]]; then
    local c
    c=$(find_container "$service" || true)
    [[ -n "$c" ]] || fail "Container for '$service' not found"
    info "Restarting $c..."
    docker restart "$c" >/dev/null
    ok "$c restarted"
  else
    info "Restarting stack..."
    _compose restart
    ok "Stack restarted"
  fi
}

cmd_stop()  { _audit stop;  _compose down; ok "All services stopped"; }
cmd_start() { _audit start; ensure_coolify_network; _compose up -d; ok "All services started"; }

cmd_rotate_secrets() {
  _audit rotate-secrets
  header "Zero-Mismatch Secret Rotation"

  local db_c
  db_c=$(find_container db || true)
  [[ -n "$db_c" ]] || fail "Database container must be running to rotate passwords safely."

  warn "This rotates ALL PostgreSQL service passwords (postgres, supabase_admin, authenticator,"
  warn "supabase_auth_admin, supabase_storage_admin, supabase_functions_admin, pgbouncer)"
  warn "and generates a matching JWT_SECRET + ANON_KEY + SERVICE_ROLE_KEY."
  echo -n "Continue? [y/N]: "
  read -r confirm
  [[ "$confirm" =~ ^[Yy]$ ]] || { info "Cancelled"; exit 0; }

  local new_pg_pass new_jwt_secret new_anon new_service
  new_pg_pass=$(openssl rand -hex 24)
  new_jwt_secret=$(openssl rand -hex 32)
  new_anon=$(generate_jwt_token "$new_jwt_secret" "anon")
  new_service=$(generate_jwt_token "$new_jwt_secret" "service_role")

  info "Updating all PostgreSQL internal roles in $db_c..."
  docker exec -i "$db_c" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
ALTER ROLE postgres                 WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE supabase_admin           WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE authenticator            WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE supabase_auth_admin      WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE supabase_storage_admin   WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE supabase_functions_admin WITH LOGIN PASSWORD '${new_pg_pass}';
ALTER ROLE pgbouncer                WITH LOGIN PASSWORD '${new_pg_pass}';
SQL
  ok "All 7 PostgreSQL roles updated"

  if [[ -f "$ENV_FILE" ]]; then
    sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$new_pg_pass|" "$ENV_FILE"
    sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://postgres:${new_pg_pass}@db:5432/postgres|" "$ENV_FILE"
    sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$new_jwt_secret|" "$ENV_FILE"
    sed -i "s|^ANON_KEY=.*|ANON_KEY=$new_anon|" "$ENV_FILE"
    sed -i "s|^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=$new_anon|" "$ENV_FILE"
    sed -i "s|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=$new_service|" "$ENV_FILE"
    sed -i "s|^SERVICE_KEY=.*|SERVICE_KEY=$new_service|" "$ENV_FILE"
    sed -i "s|^SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=$new_service|" "$ENV_FILE"
    ok "Updated $ENV_FILE"
  fi

  echo ""
  warn "ACTION REQUIRED (Coolify / Compose): Update these env vars then Redeploy (builds new ANON_KEY into UI):"
  echo "POSTGRES_PASSWORD=$new_pg_pass"
  echo "JWT_SECRET=$new_jwt_secret"
  echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$new_anon"
  echo "SUPABASE_SERVICE_ROLE_KEY=$new_service"
}

cmd_cleanup() {
  _audit cleanup
  header "Safe Docker Cleanup"
  docker image prune -f
  docker builder prune -f --filter "until=168h"
  ok "Safe cleanup complete (volumes untouched)"
}

cmd_version() {
  _audit version
  header "Version Info"
  local app_c db_c
  app_c=$(find_container app || true)
  db_c=$(find_container db || true)
  log "  Host OS:         $(. /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-unknown}" || uname -s)"
  log "  Coolify host:    $(is_coolify_host && echo yes || echo no)"
  log "  App container:   ${app_c:-none}"
  log "  DB container:    ${db_c:-none}"
  [[ -n "$app_c" ]] && log "  Node.js:         $(docker exec "$app_c" node --version 2>/dev/null || echo 'N/A')"
  [[ -n "$db_c" ]]  && log "  PostgreSQL:      $(docker exec "$db_c" psql -U postgres -tAc 'SELECT version()' 2>/dev/null | head -c 60 || echo 'N/A')"
  log "  Docker:          $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo 'N/A')"
  log "  Compose:         $(docker compose version --short 2>/dev/null || echo 'N/A')"
}

cmd_studio_url() {
  load_env_file "$ENV_FILE"
  local ip
  ip=$(curl -4 -sf --max-time 4 ifconfig.me 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo "localhost")
  log "${CYAN}Website:${NC}      ${NEXT_PUBLIC_SITE_URL:-https://www.elsxglobal.com}"
  log "${CYAN}API Gateway:${NC}  http://${ip}:8000 (internal)"
}

cmd_top() {
  local proj ids
  proj=$(detect_compose_project)
  ids=$(docker ps --filter "label=com.docker.compose.project=${proj}" -q 2>/dev/null || true)
  # shellcheck disable=SC2086
  [[ -n "$ids" ]] && docker stats $ids || docker stats
}

cmd_help() {
  echo ""
  log "${BOLD}${BLUE}ELSxGlobal + VaultHost Management CLI (Debian / Ubuntu / Docker / Coolify)${NC}"
  log "${CYAN}Usage:${NC} ./scripts/manage.sh <command> [args]"
  echo ""
  log "  autopilot [flags]  1-click install / coolify / update / maintain (--install --cron --domain URL)"
  log "  status | logs [svc] | top | health [--auto-heal] | version"
  log "  start | stop | restart [svc] | deploy"
  log "  backup [name] | restore [file] | migrate | psql [sql] | shell [svc]"
  log "  rotate-secrets | cleanup"
  echo ""
}

CMD="${1:-help}"
shift 2>/dev/null || true

case "$CMD" in
  autopilot)      cmd_autopilot "$@" ;;
  status)         cmd_status ;;
  logs)           cmd_logs "$@" ;;
  backup)         cmd_backup "${1:-manual}" ;;
  restore)        cmd_restore "${1:-}" ;;
  migrate)        cmd_migrate ;;
  shell)          cmd_shell "${1:-app}" ;;
  psql)           cmd_psql "${1:-}" ;;
  deploy)         cmd_deploy "$@" ;;
  restart)        cmd_restart "${1:-}" ;;
  stop)           cmd_stop ;;
  start)          cmd_start ;;
  health)         cmd_health "$@" ;;
  rotate-secrets) cmd_rotate_secrets ;;
  studio-url)     cmd_studio_url ;;
  cleanup)        cmd_cleanup ;;
  version)        cmd_version ;;
  top)            cmd_top ;;
  help|--help|-h) cmd_help ;;
  *)              warn "Unknown command: $CMD"; cmd_help; exit 1 ;;
esac
