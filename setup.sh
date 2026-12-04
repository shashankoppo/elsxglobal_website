#!/usr/bin/env bash
# ==============================================================================
# ELSxGlobal + VaultHost — 1-Click Entrypoint (delegates to scripts/autopilot.sh)
# ==============================================================================
# Usage:
#   sudo bash setup.sh --install --domain https://www.elsxglobal.com --cron
#   sudo bash setup.sh --coolify --domain https://www.elsxglobal.com --cron
#   sudo bash setup.sh --update
#   sudo bash setup.sh --maintain
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/scripts/autopilot.sh" ]]; then
  exec bash "$SCRIPT_DIR/scripts/autopilot.sh" "$@"
fi

# Fallback remote clone if executed standalone via curl/wget
INSTALL_DIR="${INSTALL_DIR:-/opt/elsxglobal}"
REPO="https://github.com/shashankoppo/elsxglobal_website.git"
if [[ ! -d "$INSTALL_DIR/.git" ]]; then
  git clone --depth=1 "$REPO" "$INSTALL_DIR"
fi
exec bash "$INSTALL_DIR/project/scripts/autopilot.sh" "$@"
