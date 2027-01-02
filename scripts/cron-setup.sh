#!/usr/bin/env bash
# =================================================================
# ELSxGlobal + VaultHost — Cron Job Installer
# =================================================================
# Run once on the server: bash scripts/cron-setup.sh
# =================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="/var/log/elsxglobal"
BACKUP_DIR="/opt/elsxglobal/backups"
SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://www.elsxglobal.com}"

GREEN='\033[0;32m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'
ok()   { echo -e "${GREEN}  ✓${NC}  $*"; }
info() { echo -e "${CYAN}  ➜${NC}  $*"; }

mkdir -p "$LOG_DIR" "$BACKUP_DIR"

CRON_ENV_FILE="${CRON_ENV_FILE:-/opt/elsxglobal/.cron-env}"
if [ -n "${ADMIN_SECRET:-}" ]; then
  umask 077
  mkdir -p "$(dirname "$CRON_ENV_FILE")"
  printf 'ADMIN_SECRET=%s\n' "$ADMIN_SECRET" > "$CRON_ENV_FILE"
  chmod 600 "$CRON_ENV_FILE"
  ok "Wrote cron secret file $CRON_ENV_FILE"
else
  info "ADMIN_SECRET was not in this shell. Cron scripts will read $CRON_ENV_FILE if you write it later."
fi

# Create logrotate config
cat > /etc/logrotate.d/elsxglobal <<'LOGROTATE'
/var/log/elsxglobal/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 root root
    sharedscripts
    postrotate
        /bin/true
    endscript
}
LOGROTATE
ok "Logrotate config installed at /etc/logrotate.d/elsxglobal"

# Install crontab
CRON_CONTENT="# =================================================================
# ELSxGlobal + VaultHost — Production Cron Jobs
# Managed by: $SCRIPT_DIR/cron-setup.sh
# =================================================================

# Nightly backup at 2:00 AM UTC (works for both Docker Compose and Coolify)
0 2 * * * $SCRIPT_DIR/backup.sh nightly >> $LOG_DIR/backup.log 2>&1

# Health check + auto-heal every 5 minutes (restarts crashed containers, logs issues)
*/5 * * * * $SCRIPT_DIR/health-monitor.sh --auto-heal --quiet >> $LOG_DIR/health.log 2>&1

# Ecosystem desk/service monitors every 5 minutes
*/5 * * * * ECOSYSTEM_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/ecosystem-collect.mjs >> $LOG_DIR/ecosystem-collect.log 2>&1

# A-03: hourly storage/tunnel meter collectors (secret from env or /opt/elsxglobal/.cron-env)
0 * * * * METER_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/meter-collect.mjs >> $LOG_DIR/meter-collect.log 2>&1

# VaultDNS delegation, PowerDNS reconciliation, and query meter
15 * * * * DNS_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/dns-collect.mjs >> $LOG_DIR/dns-collect.log 2>&1

# Worker cron triggers every minute on this control plane
* * * * * WORKER_CRON_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/worker-cron-collect.mjs >> $LOG_DIR/worker-cron-collect.log 2>&1

# Domain registrar sync every 2 hours
30 */2 * * * DOMAIN_SYNC_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/domain-sync.mjs >> $LOG_DIR/domain-sync.log 2>&1

# Daily renewal / offer notification collector at 06:15 UTC
15 6 * * * NOTIFICATION_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/notification-collect.mjs >> $LOG_DIR/notification-collect.log 2>&1

# Portal alert rules every 15 minutes
*/15 * * * * ALERT_COLLECT_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/alert-collect.mjs >> $LOG_DIR/alert-collect.log 2>&1

# Mail outbox drain every 5 minutes (retries failed transactional mail)
*/5 * * * * MAIL_DRAIN_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/mail-drain.mjs >> $LOG_DIR/mail-drain.log 2>&1

# Orchestration drain every 5 minutes (reclaim stuck running jobs)
*/5 * * * * ORCHESTRATION_DRAIN_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/orchestration-drain.mjs >> $LOG_DIR/orchestration-drain.log 2>&1

# Event bus drain every 5 minutes (retry failed deliveries)
*/5 * * * * BUS_DRAIN_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/bus-drain.mjs >> $LOG_DIR/bus-drain.log 2>&1

# Daily usage → supplemental invoice at 06:45 UTC (flip usage_records.invoiced)
45 6 * * * USAGE_INVOICE_URL=$SITE_URL CRON_ENV_FILE=$CRON_ENV_FILE node $SCRIPT_DIR/usage-invoice.mjs >> $LOG_DIR/usage-invoice.log 2>&1

# Weekly safe Docker cleanup (Sunday 3:00 AM UTC — prunes dangling images & >7d cache only)
0 3 * * 0 docker image prune -f >> $LOG_DIR/cleanup.log 2>&1 && docker builder prune -f --filter \"until=168h\" >> $LOG_DIR/cleanup.log 2>&1

# Monthly log rotation force
0 0 1 * * /usr/sbin/logrotate -f /etc/logrotate.d/elsxglobal >> $LOG_DIR/logrotate.log 2>&1
"

# Install without overwriting existing unrelated entries
(crontab -l 2>/dev/null | grep -v "ELSxGlobal" | grep -v "elsxglobal" | grep -v "autopilot.sh"; echo "$CRON_CONTENT") | crontab -
ok "Cron jobs installed"

echo ""
info "Installed cron jobs:"
info "  • Nightly DB backup at 2:00 AM UTC → $BACKUP_DIR/"
info "  • Health monitor + auto-heal every 5 minutes → $LOG_DIR/health.log"
info "  • Ecosystem monitors every 5 minutes → $LOG_DIR/ecosystem-collect.log"
info "  • Hourly meter collectors (storage/tunnel) → $LOG_DIR/meter-collect.log"
info "  • Hourly VaultDNS collect (delegation, reconcile, meter) → $LOG_DIR/dns-collect.log"
info "  • Worker cron triggers every minute → $LOG_DIR/worker-cron-collect.log"
info "  • Domain registrar sync every 2 hours → $LOG_DIR/domain-sync.log"
info "  • Daily renewal notification collector (06:15 UTC) → $LOG_DIR/notification-collect.log"
info "  • Portal alert evaluation every 15 minutes → $LOG_DIR/alert-collect.log"
info "  • Mail outbox drain every 5 minutes → $LOG_DIR/mail-drain.log"
info "  • Orchestration drain every 5 minutes → $LOG_DIR/orchestration-drain.log"
info "  • Event bus drain every 5 minutes → $LOG_DIR/bus-drain.log"
info "  • Daily usage invoice job (06:45 UTC) → $LOG_DIR/usage-invoice.log"
info "  • Weekly safe Docker image & build-cache cleanup (Sundays 3:00 AM UTC)"
info "  • Monthly log rotation on 1st of each month"
echo ""
echo -e "${BOLD}${GREEN}✓ Cron setup complete!${NC}"
