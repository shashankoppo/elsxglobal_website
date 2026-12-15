#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — Health Monitor & Auto-Heal (Docker + Coolify)
# ==============================================================================
# Usage: ./scripts/health-monitor.sh [--quiet] [--json] [--auto-heal]
# Exit codes: 0=healthy, 1=degraded, 2=critical
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_lib.sh
source "$SCRIPT_DIR/_lib.sh"

QUIET=false
JSON_OUTPUT=false
AUTO_HEAL=false
for arg in "$@"; do
  case "$arg" in
    --quiet)     QUIET=true ;;
    --json)      JSON_OUTPUT=true; QUIET=true ;;
    --auto-heal) AUTO_HEAL=true ;;
  esac
done

LOG_DIR="/var/log/elsxglobal"
LOG_FILE="${LOG_DIR}/last-health.json"
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
SERVICES=("db" "auth" "rest" "storage" "meta" "studio" "api-gw" "app")

DISK_WARN=75
DISK_CRIT=90
MEM_WARN=80
MEM_CRIT=95
BACKUP_WARN_HOURS=25
BACKUP_DIR="/opt/elsxglobal/backups"

OVERALL_STATUS="healthy"
declare -A CHECK_RESULTS

hlog() {
  $QUIET && return
  local level="$1"; shift
  case "$level" in
    ok)   echo -e "  ${GREEN}✔${NC} $*" ;;
    warn) echo -e "  ${YELLOW}⚠${NC} $*" ;;
    crit) echo -e "  ${RED}✖${NC} $*" ;;
    info) echo -e "  ${CYAN}→${NC} $*" ;;
  esac
}

set_status() {
  local name="$1" level="$2" msg="$3"
  CHECK_RESULTS["$name"]="${level}:${msg}"
  if [[ "$level" == "crit" && "$OVERALL_STATUS" != "critical" ]]; then
    OVERALL_STATUS="critical"
  elif [[ "$level" == "warn" && "$OVERALL_STATUS" == "healthy" ]]; then
    OVERALL_STATUS="degraded"
  fi
}

check_containers() {
  $QUIET || echo -e "\n${BOLD}▸ Docker Containers${NC}"
  for svc in "${SERVICES[@]}"; do
    local cname
    cname=$(find_container "$svc" || true)
    if [[ -z "$cname" ]]; then
      hlog crit "${svc}: container not found"
      set_status "$svc" "crit" "not found"
      continue
    fi

    local state health
    state=$(docker inspect --format '{{.State.Status}}' "$cname" 2>/dev/null || echo "missing")
    health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cname" 2>/dev/null || echo "none")

    if [[ "$state" != "running" || "$health" == "unhealthy" ]]; then
      if $AUTO_HEAL; then
        hlog warn "${svc} (${cname}): state=${state} health=${health} — auto-restarting..."
        docker restart "$cname" >/dev/null 2>&1 || true
        echo "[${TIMESTAMP}] AUTO-HEAL restarted ${cname} (state=${state} health=${health})" >> "${LOG_DIR}/autoheal.log" 2>/dev/null || true
      fi
      if [[ "$state" != "running" ]]; then
        hlog crit "${svc} (${cname}): state=${state}"
        set_status "$svc" "crit" "state=${state}"
      else
        hlog warn "${svc} (${cname}): running but health=unhealthy"
        set_status "$svc" "warn" "unhealthy"
      fi
    else
      hlog ok "${svc} (${cname}): running (health=${health})"
      set_status "$svc" "ok" "running"
    fi
  done
}

check_app_http() {
  $QUIET || echo -e "\n${BOLD}▸ Application HTTP${NC}"
  local app_c http_code="000"
  app_c=$(find_container app || true)

  if [[ -n "$app_c" ]]; then
    http_code=$(docker exec "$app_c" curl -s -o /dev/null -w "%{http_code}" --max-time 8 http://localhost:80/api/health 2>/dev/null || echo "000")
  else
    http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 http://localhost:80/api/health 2>/dev/null || echo "000")
  fi

  if [[ "$http_code" == "200" ]]; then
    hlog ok "GET /api/health → HTTP ${http_code}"
    set_status "app_http" "ok" "HTTP 200"
  elif [[ "$http_code" == "000" ]]; then
    hlog crit "GET /api/health → unreachable"
    set_status "app_http" "crit" "unreachable"
  else
    hlog warn "GET /api/health → HTTP ${http_code}"
    set_status "app_http" "warn" "HTTP ${http_code}"
  fi
}

check_disk() {
  $QUIET || echo -e "\n${BOLD}▸ Disk Usage${NC}"
  local usage
  usage=$(df / --output=pcent | tail -1 | tr -d ' %')
  if (( usage >= DISK_CRIT )); then
    hlog crit "Root disk: ${usage}% used (critical >=${DISK_CRIT}%)"
    set_status "disk" "crit" "${usage}% used"
  elif (( usage >= DISK_WARN )); then
    hlog warn "Root disk: ${usage}% used (warn >=${DISK_WARN}%)"
    set_status "disk" "warn" "${usage}% used"
  else
    hlog ok "Root disk: ${usage}% used"
    set_status "disk" "ok" "${usage}% used"
  fi
}

check_memory() {
  $QUIET || echo -e "\n${BOLD}▸ Memory Usage${NC}"
  local total avail used usage
  total=$(awk '/MemTotal/{print $2}' /proc/meminfo)
  avail=$(awk '/MemAvailable/{print $2}' /proc/meminfo)
  used=$(( total - avail ))
  usage=$(( used * 100 / total ))
  if (( usage >= MEM_CRIT )); then
    hlog crit "Memory: ${usage}% used"
    set_status "memory" "crit" "${usage}% used"
  elif (( usage >= MEM_WARN )); then
    hlog warn "Memory: ${usage}% used"
    set_status "memory" "warn" "${usage}% used"
  else
    hlog ok "Memory: ${usage}% used"
    set_status "memory" "ok" "${usage}% used"
  fi
}

check_backups() {
  $QUIET || echo -e "\n${BOLD}▸ Backups${NC}"
  if [[ ! -d "$BACKUP_DIR" ]]; then
    hlog warn "Backup dir missing ($BACKUP_DIR)"
    set_status "backup" "warn" "missing dir"
    return
  fi
  local latest
  latest=$(find "$BACKUP_DIR" -name '*.dump' -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -1 | awk '{print $2}' || true)
  if [[ -z "$latest" ]]; then
    hlog warn "No database backups found yet"
    set_status "backup" "warn" "none"
    return
  fi
  local mtime age_hours
  mtime=$(stat -c %Y "$latest" 2>/dev/null || echo 0)
  age_hours=$(( ( $(date +%s) - mtime ) / 3600 ))
  if (( age_hours >= BACKUP_WARN_HOURS )); then
    hlog warn "Latest backup $(basename "$latest") is ${age_hours}h old"
    set_status "backup" "warn" "${age_hours}h old"
  else
    hlog ok "Latest backup: $(basename "$latest") (${age_hours}h ago)"
    set_status "backup" "ok" "${age_hours}h ago"
  fi
}

write_json_summary() {
  mkdir -p "$LOG_DIR" 2>/dev/null || true
  local checks_json="{"
  local first=true
  for k in "${!CHECK_RESULTS[@]}"; do
    local val="${CHECK_RESULTS[$k]}"
    local lvl="${val%%:*}"
    local msg="${val#*:}"
    $first || checks_json+=","
    first=false
    checks_json+="\"${k}\":{\"level\":\"${lvl}\",\"message\":\"${msg}\"}"
  done
  checks_json+="}"
  local json="{\"timestamp\":\"${TIMESTAMP}\",\"status\":\"${OVERALL_STATUS}\",\"checks\":${checks_json}}"
  echo "$json" > "$LOG_FILE" 2>/dev/null || true
  $JSON_OUTPUT && echo "$json" || true
}

notify_ops_webhook() {
  # Optional thin alert — set OPS_ALERT_WEBHOOK (Slack/Discord/generic POST). No paging product.
  local webhook="${OPS_ALERT_WEBHOOK:-}"
  [[ -z "$webhook" ]] && return 0
  [[ "$OVERALL_STATUS" != "critical" && "$OVERALL_STATUS" != "degraded" ]] && return 0
  local payload
  payload=$(printf '{"text":"ELSxGlobal health %s at %s","status":"%s","host":"%s"}' \
    "$OVERALL_STATUS" "$TIMESTAMP" "$OVERALL_STATUS" "$(hostname 2>/dev/null || echo unknown)")
  curl -sS -m 5 -X POST -H 'Content-Type: application/json' -d "$payload" "$webhook" >/dev/null 2>&1 || true
}

$QUIET || header "ELSxGlobal Health Monitor — ${TIMESTAMP}"
check_containers
check_app_http
check_disk
check_memory
check_backups
write_json_summary
notify_ops_webhook

case "$OVERALL_STATUS" in
  healthy)  $QUIET || ok "Overall status: HEALTHY"; exit 0 ;;
  degraded) $QUIET || warn "Overall status: DEGRADED"; exit 1 ;;
  *)        $QUIET || echo -e "${RED}  ✖ Overall status: CRITICAL${NC}"; exit 2 ;;
esac
