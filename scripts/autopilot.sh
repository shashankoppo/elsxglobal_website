#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — 1-Click Industry-Grade Autopilot
# ==============================================================================
# Compatible with:
#   - Debian 11 / 12 / 13
#   - Ubuntu 20.04 / 22.04 / 24.04
#   - Standalone Docker Engine + Compose v2
#   - Coolify v4 (auto-detected)
#
# USAGE
#   1-Click Full Fresh Install (Debian/Ubuntu + Docker + Env + Deploy + Cron):
#     sudo bash scripts/autopilot.sh --install --domain https://www.elsxglobal.com --cron
#
#   1-Click Coolify Prep (Print/Verify Secrets + Install Host Backups/Monitoring):
#     sudo bash scripts/autopilot.sh --coolify --domain https://www.elsxglobal.com --cron
#
#   1-Click Update / Redeploy (Git Pull + Zero-Break Rebuild + Smoke Check):
#     sudo bash scripts/autopilot.sh --update
#
#   1-Click Maintenance Sweep (Health + Auto-Heal + Backup + Safe Prune):
#     sudo bash scripts/autopilot.sh --maintain
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_lib.sh
source "$SCRIPT_DIR/_lib.sh"

ENV_FILE="$PROJECT_ROOT/.env"
COMPOSE_FILE="$PROJECT_ROOT/docker-compose.yml"

ACTION="auto"          # install | update | maintain | coolify | print-env | auto
MODE="auto"            # auto | docker | coolify
DOMAIN=""
ENABLE_CRON=false
FORCE_ENV=false
NON_INTERACTIVE=false

for arg in "$@"; do
  case "$arg" in
    --install)          ACTION="install" ;;
    --update|--deploy)  ACTION="update" ;;
    --maintain)         ACTION="maintain" ;;
    --coolify)          ACTION="coolify"; MODE="coolify" ;;
    --print-env)        ACTION="print-env" ;;
    --cron)             ENABLE_CRON=true ;;
    --force-env)        FORCE_ENV=true ;;
    --yes|-y)           NON_INTERACTIVE=true ;;
    --mode=*)           MODE="${arg#*=}" ;;
    --domain=*)         DOMAIN="${arg#*=}" ;;
    --domain)           shift; DOMAIN="${1:-}" ;;
    --help|-h)
      sed -n '2,24p' "$0"
      exit 0
      ;;
  esac
done

# Allow `--domain https://...` two-arg form
while [[ $# -gt 0 ]]; do
  if [[ "$1" == "--domain" && -n "${2:-}" ]]; then
    DOMAIN="$2"
    shift 2
  else
    shift
  fi
done

require_root_for_apt() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    fail "Please run with sudo/root for system package & cron installation."
  fi
}

# ── 1. Debian / Ubuntu System Bootstrap ────────────────────────────────────────
install_os_prerequisites() {
  detect_os
  header "OS & Engine Check (${OS_ID} ${OS_VERSION})"

  case "$OS_ID" in
    debian|ubuntu)
      ok "Supported OS detected: ${OS_ID} ${OS_VERSION} (${OS_CODENAME})"
      ;;
    *)
      warn "Unrecognized OS '${OS_ID}' — attempting standard Docker checks anyway."
      ;;
  esac

  local need_apt=false
  for cmd in curl openssl python3; do
    command -v "$cmd" >/dev/null 2>&1 || need_apt=true
  done

  if $need_apt && [[ "$OS_ID" == "debian" || "$OS_ID" == "ubuntu" ]]; then
    require_root_for_apt
    info "Installing host utilities (curl, openssl, python3, ca-certificates, cron, logrotate)..."
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq curl openssl python3 ca-certificates gnupg cron logrotate >/dev/null
    ok "Host utilities installed"
  fi

  # Install Docker Engine + Compose v2 if missing (official Docker repo for Debian/Ubuntu)
  if ! command -v docker >/dev/null 2>&1; then
    if [[ "$OS_ID" != "debian" && "$OS_ID" != "ubuntu" ]]; then
      fail "Docker is not installed. Please install Docker 24+ manually."
    fi
    require_root_for_apt
    info "Installing Docker CE & Compose v2 for ${OS_ID} ${OS_CODENAME}..."
    export DEBIAN_FRONTEND=noninteractive
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL "https://download.docker.com/linux/${OS_ID}/gpg" -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${OS_ID} ${OS_CODENAME} stable" \
      > /etc/apt/sources.list.d/docker.list
    apt-get update -qq
    apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
    systemctl enable --now docker
    ok "Docker CE + Compose v2 installed and enabled"
  else
    ok "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo 'present') ready"
  fi

  if ! docker compose version >/dev/null 2>&1; then
    require_root_for_apt
    info "Installing docker-compose-plugin..."
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq && apt-get install -y -qq docker-compose-plugin >/dev/null
  fi
  ok "Docker Compose $(docker compose version --short 2>/dev/null || echo 'v2') ready"

  mkdir -p /opt/elsxglobal/backups /var/log/elsxglobal
  chmod 750 /opt/elsxglobal/backups /var/log/elsxglobal
  chmod +x "$SCRIPT_DIR"/*.sh "$SCRIPT_DIR"/migrate.mjs 2>/dev/null || true
  ensure_coolify_network
}

# ── 2. Secret Bundle Generation ────────────────────────────────────────────────
generate_secret_bundle() {
  local site_url="${DOMAIN:-https://www.elsxglobal.com}"
  site_url="${site_url%/}"

  local pg_pass jwt_secret anon_key service_key admin_secret setup_secret gw_secret audit_key meta_key
  pg_pass=$(openssl rand -hex 24)
  jwt_secret=$(openssl rand -hex 32)
  anon_key=$(generate_jwt_token "$jwt_secret" "anon")
  service_key=$(generate_jwt_token "$jwt_secret" "service_role")
  admin_secret=$(openssl rand -hex 32)
  setup_secret=$(openssl rand -hex 24)
  gw_secret=$(openssl rand -hex 32)
  audit_key=$(openssl rand -hex 32)
  meta_key=$(openssl rand -hex 16)

  cat <<EOF
# ==============================================================================
# ELSxGlobal + VaultHost — Production Environment Configuration
# Generated by autopilot.sh on $(date -u '+%Y-%m-%dT%H:%M:%SZ')
# ==============================================================================
NODE_ENV=production
NEXT_PUBLIC_SITE_URL=${site_url}
NEXT_PUBLIC_SUPABASE_URL=${site_url}
API_EXTERNAL_URL=${site_url}
SITE_URL=${site_url}
SUPABASE_URL=http://api-gw:8000

# Database & Service Mesh Passwords (single source propagated to all services)
POSTGRES_PASSWORD=${pg_pass}
POSTGRES_DB=postgres
POSTGRES_PORT=5432
DATABASE_URL=postgresql://postgres:${pg_pass}@db:5432/postgres

# Supabase JWT Auth (ANON & SERVICE_ROLE cryptographically match JWT_SECRET)
JWT_SECRET=${jwt_secret}
JWT_EXPIRY=3600
ANON_KEY=${anon_key}
NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon_key}
SERVICE_ROLE_KEY=${service_key}
SERVICE_KEY=${service_key}
SUPABASE_SERVICE_ROLE_KEY=${service_key}
PG_META_CRYPTO_KEY=${meta_key}

# Application Security Secrets
ADMIN_SECRET=${admin_secret}
ADMIN_SETUP_SECRET=${setup_secret}
ACTION_GATEWAY_SECRET=${gw_secret}
AUDIT_SIGNING_KEY=${audit_key}

# Razorpay (replace placeholders with live keys before accepting real payments)
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_placeholder
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Migrations & Backups
SKIP_MIGRATIONS=false
MIGRATIONS_STRICT=false
BACKUP_KEEP_COUNT=30
EOF
}

ensure_env_file() {
  header "Environment Configuration"
  if [[ -f "$ENV_FILE" && "$FORCE_ENV" == "false" ]]; then
    ok "Preserving existing $ENV_FILE (use --force-env to regenerate)"
    load_env_file "$ENV_FILE"
  else
    generate_secret_bundle > "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    ok "Generated fresh cryptographic secrets in $ENV_FILE (chmod 600)"
    load_env_file "$ENV_FILE"
  fi

  if command -v node >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/tools/validate-env.mjs" ]]; then
    node "$PROJECT_ROOT/tools/validate-env.mjs" || warn "Env validation warnings above — review before going live."
  fi
}

# ── 3. Wait for App Health & Run Post-Deploy Verification ─────────────────────
wait_for_stack_health() {
  header "Waiting for Stack Convergence (max 240s)"
  local app_c
  app_c=$(find_container app || true)
  local elapsed=0
  while (( elapsed < 240 )); do
    app_c=$(find_container app || true)
    if [[ -n "$app_c" ]]; then
      local code
      code=$(docker exec "$app_c" curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://localhost:80/api/health 2>/dev/null || echo "000")
      if [[ "$code" == "200" ]]; then
        ok "App container ($app_c) is healthy (HTTP 200 after ${elapsed}s)"
        return 0
      fi
      echo -ne "  Converging... ${elapsed}s (/api/health -> HTTP ${code})\r"
    fi
    sleep 5
    elapsed=$((elapsed + 5))
  done
  echo ""
  warn "Stack did not reach HTTP 200 within 240s. Checking status:"
  bash "$SCRIPT_DIR/health-monitor.sh" || true
  return 1
}

# ── 4. Actions ─────────────────────────────────────────────────────────────────
run_install() {
  install_os_prerequisites
  ensure_env_file

  if [[ "$MODE" == "auto" ]] && is_coolify_host; then
    MODE="coolify"
  elif [[ "$MODE" == "auto" ]]; then
    MODE="docker"
  fi

  if [[ "$MODE" == "coolify" ]]; then
    run_coolify_mode
  else
    header "Deploying Full Stack via Docker Compose"
    cd "$PROJECT_ROOT"
    docker compose -f "$COMPOSE_FILE" pull --ignore-buildable || true
    docker compose -f "$COMPOSE_FILE" up -d --build
    wait_for_stack_health
  fi

  if $ENABLE_CRON; then
    header "Installing Automated Maintenance & Backups"
    bash "$SCRIPT_DIR/cron-setup.sh"
  fi
}

run_coolify_mode() {
  header "Coolify Host Mode"
  info "Coolify manages container lifecycle directly. Installing host maintenance only."
  if [[ ! -f "$ENV_FILE" ]]; then
    generate_secret_bundle > "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    ok "Generated reference secrets in $ENV_FILE (copy into Coolify -> Environment Variables)"
  fi
  echo ""
  info "Verify Coolify Environment Variables match these critical keys:"
  echo "  • POSTGRES_PASSWORD, JWT_SECRET (>=32 chars), NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY"
  echo "  • NEXT_PUBLIC_SUPABASE_URL = ${DOMAIN:-https://www.elsxglobal.com} (MUST be set BEFORE build)"
  echo "  • ADMIN_SECRET, ADMIN_SETUP_SECRET (first deploy only), AUDIT_SIGNING_KEY"
  echo ""
}

run_update() {
  install_os_prerequisites
  if is_coolify_host && [[ "$MODE" != "docker" ]]; then
    warn "Coolify host detected — trigger Redeploy in Coolify UI (or pass --mode=docker to override)."
    wait_for_stack_health || true
    return 0
  fi

  header "Zero-Break Update & Redeploy"
  cd "$PROJECT_ROOT"
  info "Creating pre-update safety DB backup..."
  bash "$SCRIPT_DIR/backup.sh" "pre-update-$(date -u +%Y%m%d%H%M%S)" || warn "Pre-update backup skipped (DB not running yet?)"

  info "Pulling latest git main..."
  git pull --ff-only origin main

  info "Building updated images and rolling containers..."
  docker compose -f "$COMPOSE_FILE" pull --ignore-buildable || true
  docker compose -f "$COMPOSE_FILE" up -d --build --remove-orphans
  wait_for_stack_health
  ok "Update complete!"
}

run_maintain() {
  header "Automated Maintenance Sweep"
  local rc=0
  bash "$SCRIPT_DIR/health-monitor.sh" --auto-heal || rc=$?
  bash "$SCRIPT_DIR/backup.sh" "maintenance" || warn "Backup failed"

  info "Pruning dangling images and build cache older than 7 days..."
  docker image prune -f >/dev/null 2>&1 || true
  docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true
  ok "Maintenance sweep complete (health exit=${rc})"
  return "$rc"
}

if [[ "$ACTION" == "print-env" ]]; then
  generate_secret_bundle
  exit 0
fi

if [[ "$ACTION" == "auto" ]]; then
  if is_coolify_host; then
    ACTION="coolify"
  else
    ACTION="install"
  fi
fi

case "$ACTION" in
  install)  run_install ;;
  coolify)  install_os_prerequisites; run_coolify_mode; $ENABLE_CRON && bash "$SCRIPT_DIR/cron-setup.sh" ;;
  update)   run_update ;;
  maintain) run_maintain ;;
  *)        fail "Unknown action: $ACTION" ;;
esac
