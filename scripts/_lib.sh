#!/usr/bin/env bash
# ==============================================================================
# scripts/_lib.sh — Shared Platform & Container Discovery Library
# ==============================================================================
# Supports: Debian 11/12/13, Ubuntu 20.04/22.04/24.04, Docker Compose v2, Coolify v4
# Sourced by: autopilot.sh, manage.sh, backup.sh, restore.sh, health-monitor.sh
# ==============================================================================

LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$LIB_DIR")"

# ── Colours (disabled automatically when not a TTY) ────────────────────────────
if [[ -t 1 ]]; then
  GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'
  BLUE='\033[0;34m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'
else
  GREEN=''; RED=''; YELLOW=''; BLUE=''; CYAN=''; BOLD=''; NC=''
fi

log()    { echo -e "$*"; }
info()   { echo -e "${BLUE}  ➜${NC}  $*"; }
ok()     { echo -e "${GREEN}  ✓${NC}  $*"; }
warn()   { echo -e "${YELLOW}  ⚠${NC}  $*"; }
fail()   { echo -e "${RED}  ✗${NC}  $*" >&2; exit 1; }
header() { echo -e "\n${BOLD}${CYAN}=== $* ===${NC}\n"; }

# ── OS & Runtime Detection ─────────────────────────────────────────────────────
detect_os() {
  OS_ID="unknown"
  OS_VERSION="unknown"
  OS_CODENAME="unknown"
  if [[ -f /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    OS_ID="${ID:-unknown}"
    OS_VERSION="${VERSION_ID:-unknown}"
    OS_CODENAME="${VERSION_CODENAME:-unknown}"
  fi
}

is_coolify_host() {
  [[ -d /data/coolify ]] || docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^coolify$'
}

# Map logical service name -> legacy fixed container name
_legacy_container_name() {
  case "$1" in
    db)       echo "supabase-db" ;;
    auth)     echo "supabase-auth" ;;
    rest)     echo "supabase-rest" ;;
    storage)  echo "supabase-storage" ;;
    meta)     echo "supabase-meta" ;;
    studio)   echo "supabase-studio" ;;
    api-gw)   echo "supabase-gateway" ;;
    app)      echo "elsxglobal-app" ;;
    backup)   echo "elsxglobal-backup" ;;
    *)        echo "$1" ;;
  esac
}

# Resolve actual running container name across BOTH plain Docker Compose AND Coolify
# Coolify names containers "<service>-<uuid>-<timestamp>" and sets compose service label.
find_container() {
  local service="$1"
  local fixed
  fixed=$(_legacy_container_name "$service")

  # 1. Exact fixed container name (plain docker compose)
  if docker container inspect "$fixed" >/dev/null 2>&1; then
    echo "$fixed"
    return 0
  fi

  # 2. Coolify / custom compose project: match compose service label + our stack markers
  local by_label
  by_label=$(docker ps -a --filter "label=com.docker.compose.service=${service}" \
    --format '{{.Names}}' 2>/dev/null | grep -E "^(${service}-|supabase-|elsxglobal-)" | head -1 || true)
  if [[ -n "$by_label" ]]; then
    echo "$by_label"
    return 0
  fi

  # 3. Any container with exact service label
  by_label=$(docker ps -a --filter "label=com.docker.compose.service=${service}" \
    --format '{{.Names}}' 2>/dev/null | head -1 || true)
  if [[ -n "$by_label" ]]; then
    echo "$by_label"
    return 0
  fi

  return 1
}

# Detect compose project name (elsxglobal or Coolify resource UUID)
detect_compose_project() {
  local app_c
  app_c=$(find_container app || true)
  if [[ -n "$app_c" ]]; then
    docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$app_c" 2>/dev/null || echo "elsxglobal"
  else
    echo "elsxglobal"
  fi
}

# Ensure external 'coolify' Docker network exists on non-Coolify Debian/Ubuntu hosts
ensure_coolify_network() {
  if ! docker network inspect coolify >/dev/null 2>&1; then
    info "Creating Docker network 'coolify'..."
    docker network create coolify >/dev/null
    ok "Created Docker network 'coolify'"
  fi
}

# Generate HS256 JWT (prefers node, falls back to python3 or openssl)
generate_jwt_token() {
  local secret="$1"
  local role="$2"
  if command -v node >/dev/null 2>&1; then
    node -e "
      const c = require('crypto');
      const h = Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
      const iat = Math.floor(Date.now()/1000);
      const p = Buffer.from(JSON.stringify({role:'${role}',iss:'supabase',iat,exp:iat+315360000})).toString('base64url');
      const s = c.createHmac('sha256', process.argv[1]).update(h+'.'+p).digest('base64url');
      process.stdout.write(h+'.'+p+'.'+s);
    " "$secret"
  elif command -v python3 >/dev/null 2>&1; then
    python3 - "$secret" "$role" <<'PYEOF'
import base64, hashlib, hmac, json, sys, time
secret, role = sys.argv[1], sys.argv[2]
def b64(obj):
    return base64.urlsafe_b64encode(json.dumps(obj, separators=(',', ':')).encode()).rstrip(b'=').decode()
h = b64({"alg": "HS256", "typ": "JWT"})
iat = int(time.time())
p = b64({"role": role, "iss": "supabase", "iat": iat, "exp": iat + 315360000})
s = base64.urlsafe_b64encode(hmac.new(secret.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()).rstrip(b'=').decode()
sys.stdout.write(f"{h}.{p}.{s}")
PYEOF
  else
    fail "Neither node nor python3 found to sign JWTs."
  fi
}

# Safe env loader (reads KEY=VALUE without executing arbitrary code)
load_env_file() {
  local env_path="${1:-$PROJECT_ROOT/.env}"
  [[ -f "$env_path" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
      local key="${BASH_REMATCH[1]}"
      local val="${BASH_REMATCH[2]}"
      val="${val#\"}" ; val="${val%\"}"
      val="${val#\'}" ; val="${val%\'}"
      export "$key=$val"
    fi
  done < "$env_path"
}
