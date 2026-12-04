# =================================================================
# ELSxGlobal + VaultHost — Command Center
# =================================================================
# Usage: make <target>
# Run 'make help' for all available commands
#
# NOTES:
#   - Most targets invoke Docker Compose (works on dev machine too)
#   - Server-side operations use ./scripts/manage.sh
#   - Windows: Use Git Bash, WSL2, or PowerShell with Docker Desktop
# =================================================================

.PHONY: help dev build up down restart deploy logs logs-app logs-db logs-auth \
        status health backup restore migrate shell psql studio typecheck lint \
        install clean setup env pull top version autopilot maintain coolify validate smoke

COMPOSE   := docker compose
PROJECT   := elsxglobal
APP_URL   := http://localhost
MANAGE    := bash ./scripts/manage.sh

# =================================================================
# HELP
# =================================================================
help:
	@echo ""
	@echo "\033[1m\033[36mELSxGlobal + VaultHost — Command Center\033[0m"
	@echo "\033[36mUsage:\033[0m make <target>"
	@echo ""
	@echo "\033[1mDEVELOPMENT\033[0m"
	@echo "  \033[32minstall\033[0m          Install npm dependencies"
	@echo "  \033[32mdev\033[0m              Start Next.js dev server (port 3000)"
	@echo "  \033[32mbuild\033[0m            Build the Docker image"
	@echo "  \033[32mtypecheck\033[0m        Run TypeScript type check (npx tsc --noEmit)"
	@echo "  \033[32mlint\033[0m             Run ESLint"
	@echo "  \033[32menv\033[0m              Copy .env.example to .env (safe, no overwrite)"
	@echo ""
	@echo "\033[1mDOCKER LIFECYCLE\033[0m"
	@echo "  \033[32msetup\033[0m            First-time: pull images + start all services"
	@echo "  \033[32mup\033[0m               Start all services (docker compose up -d)"
	@echo "  \033[32mdown\033[0m             Stop all services"
	@echo "  \033[32mrestart\033[0m          Restart all services"
	@echo "  \033[32mpull\033[0m             Pull latest Docker images"
	@echo "  \033[32mdeploy\033[0m           git pull + build + up (full redeploy)"
	@echo "  \033[32mclean\033[0m            Remove dangling Docker images and cache"
	@echo ""
	@echo "\033[1mOBSERVABILITY\033[0m"
	@echo "  \033[32mstatus\033[0m           Show all container status"
	@echo "  \033[32mhealth\033[0m           Full health check (app + DB + disk + memory)"
	@echo "  \033[32mlogs\033[0m             Stream all service logs"
	@echo "  \033[32mlogs-app\033[0m         Stream app logs only"
	@echo "  \033[32mlogs-db\033[0m          Stream database logs only"
	@echo "  \033[32mlogs-auth\033[0m        Stream auth (GoTrue) logs"
	@echo "  \033[32mtop\033[0m              Live Docker resource monitor"
	@echo "  \033[32mversion\033[0m          Show versions of all components"
	@echo ""
	@echo "\033[1mDATABASE\033[0m"
	@echo "  \033[32mbackup\033[0m           Create DB backup"
	@echo "  \033[32mrestore\033[0m          Interactive restore from backup"
	@echo "  \033[32mmigrate\033[0m          Run pending database migrations"
	@echo "  \033[32mpsql\033[0m             Open psql console"
	@echo ""
	@echo "\033[1mSHELL ACCESS\033[0m"
	@echo "  \033[32mshell\033[0m            Shell into app container"
	@echo "  \033[32mstudio\033[0m           Print Supabase Studio URL"
	@echo ""

# =================================================================
# DEVELOPMENT
# =================================================================
install:
	npm install

dev:
	npm run dev

build:
	$(COMPOSE) build app

typecheck:
	npx tsc --noEmit

lint:
	npm run lint

env:
	@[ -f .env ] && echo ".env already exists (not overwriting)" || (cp .env.example .env && echo ".env created from .env.example")

# =================================================================
# 1-CLICK AUTOMATION & DOCKER LIFECYCLE
# =================================================================
autopilot:
	bash ./scripts/autopilot.sh --install --cron

coolify:
	bash ./scripts/autopilot.sh --coolify --cron

maintain:
	bash ./scripts/autopilot.sh --maintain

validate:
	node tools/validate-env.mjs

smoke:
	node tools/smoke-test.mjs $(APP_URL)

setup:
	bash ./scripts/autopilot.sh --install

up:
	$(MANAGE) start

down:
	$(MANAGE) stop

restart:
	$(MANAGE) restart

pull:
	$(COMPOSE) pull --ignore-buildable

deploy:
	$(MANAGE) deploy

clean:
	$(MANAGE) cleanup

# =================================================================
# OBSERVABILITY
# =================================================================
status:
	$(MANAGE) status

health:
	$(MANAGE) health

logs:
	$(MANAGE) logs

logs-app:
	$(MANAGE) logs app 200

logs-db:
	$(MANAGE) logs db 100

logs-auth:
	$(MANAGE) logs auth 100

top:
	$(MANAGE) top

version:
	$(MANAGE) version

# =================================================================
# DATABASE & SHELL
# =================================================================
backup:
	$(MANAGE) backup

restore:
	$(MANAGE) restore

migrate:
	$(MANAGE) migrate

psql:
	$(MANAGE) psql

shell:
	$(MANAGE) shell app

studio:
	$(MANAGE) studio-url
