# ELSxGlobal · VaultHost Platform

> **Enterprise-grade managed hosting & cloud SaaS** — Self-contained, production-hardened, single-command deployable.

[![CI](https://img.shields.io/badge/CI-passing-brightgreen)](#) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](#) [![License](https://img.shields.io/badge/license-proprietary-red)](#)

---

## Table of Contents

1. [What This Is](#1-what-this-is)
2. [Architecture Overview](#2-architecture-overview)
3. [Service Map](#3-service-map)
4. [Quick Start (Local Dev)](#4-quick-start-local-dev)
5. [Production Deployment (Coolify)](#5-production-deployment-coolify)
6. [Environment Variables Reference](#6-environment-variables-reference)
7. [Database: Design and Password Management](#7-database-design-and-password-management)
8. [Startup Sequence and Healthchecks](#8-startup-sequence-and-healthchecks)
9. [Security Hardening](#9-security-hardening)
10. [Payment Flow](#10-payment-flow)
11. [Admin Bootstrap](#11-admin-bootstrap-first-run)
12. [Backup and Recovery](#12-backup-and-recovery)
13. [Troubleshooting Runbook](#13-troubleshooting-runbook)
14. [Database Migration Guide](#14-database-migration-guide)
15. [Contributing and Code Standards](#15-contributing-and-code-standards)
16. [Quick Reference Commands](#16-quick-reference-commands)

Also see: [AGENTS.md](./AGENTS.md) (invariants), [OPERATIONS.md](./OPERATIONS.md) (ops), [docs/audit/hyperscaler-ops-gap-2026-03.md](./docs/audit/hyperscaler-ops-gap-2026-03.md).

---

## 1. What This Is

**ELSxGlobal + VaultHost** is a full-stack, self-hosted SaaS platform under the **EvolucentSphere** brand.

| Product | URL | Description |
|---------|-----|-------------|
| Marketing site | `elsxglobal.com` | Public-facing enterprise hosting brand |
| VaultHost | `/vaulthost/*` | Managed hosting: Shared, VPS, Cloud, Dedicated, Reseller |
| Customer Portal | `/portal` | Order management, services, invoices, support tickets |
| Admin Panel | `/admin` | Master admin CRM, order fulfilment, provisioning engine |
| Cloud APIs | `/api/cloud/*` | Containers, Tunnels, Pages, KV, Workers, DNS, Queues, Managed DB |
| Action Gateway | `/api/action-gateway/*` | Dual-control approval engine for Tier-2/3 destructive ops |
| Payments | — | Razorpay (card/UPI), UPI QR, Bank Transfer |

**Everything runs in a single `docker compose up` on one server.**

---

## 2. Architecture Overview

```
                    +-------------------------------------------------+
                    |          COOLIFY PROXY (Traefik)                |
                    |     TLS termination · domain routing            |
                    +-------------------+-----------------------------+
                                        | HTTPS :443
                    +-------------------v-----------------------------+
                    |           NGINX GATEWAY  :8000                  |
                    |   /auth/v1/   ->  GoTrue                        |
                    |   /rest/v1/   ->  PostgREST                     |
                    |   /storage/v1 ->  Storage API                   |
                    |   /health     ->  200 OK (nginx self)           |
                    |   Rate-limit: auth 30 req/min, api 300 req/min  |
                    +----+---------------+---------------+------------+
                         |               |               |
              +----------v---+   +-------v------+  +----v----------+
              |  GoTrue      |   |  PostgREST   |  |  Storage API  |
              |  :9999       |   |  :3000       |  |  :5000        |
              |  Auth+JWT    |   |  REST API    |  |  File/Object  |
              +---------+----+   +------+-------+  +----+----------+
                        |               |               |
              +---------v---------------v---------------v----------+
              |          PostgreSQL 17  (Supabase)  :5432          |
              |   schemas: auth · public · storage · extensions    |
              |   RLS enabled on all user-facing tables            |
              |   Named volume: db_data  (survives reboots)        |
              +---------------------------^------------------------+
                                          |
              +---------------------------+------------------------+
              |           NEXT.JS APP   :80                       |
              |   Pages: marketing · /portal · /admin             |
              |   APIs:  /api/checkout · /api/razorpay/*          |
              |          /api/cloud/* · /api/action-gateway/*     |
              |   Middleware: JWT auth verified via GoTrue RPC     |
              |   On boot: runs DB migrations via migrate.mjs      |
              +---------------------------------------------------+
```

**Key architectural decisions:**

- **No Kubernetes.** Full stack on one VM via Docker Compose, managed by Coolify.
- **Self-hosted Supabase.** No Supabase Cloud dependency — all data stays on your server.
- **GoTrue as auth authority.** JWTs always verified via `supabase.auth.getUser()` network call. Never via local base64 decode.
- **Atomic fulfillment.** `claim_order_for_fulfillment()` PostgreSQL function prevents double-provisioning when webhook and client `/verify` race.
- **Reverse proxy chain.** Coolify Traefik -> Nginx gateway -> individual services. The public internet never reaches PostgreSQL or GoTrue directly.

---

## 3. Service Map

| Container | Image | Purpose | Internal Port | Healthcheck cmd |
|-----------|-------|---------|---------------|-----------------|
| `supabase-db` | `supabase/postgres:17.6.1.136` | Primary database | 5432 | `pg_isready -U postgres` |
| `supabase-auth` | `supabase/gotrue:v2.197.0` | Auth, JWT mint, OTP | 9999 | `wget GoTrue /health` |
| `supabase-rest` | `postgrest/postgrest:v14.18` | Auto-REST over PostgreSQL | 3000 | `postgrest --ready` |
| `supabase-storage` | `supabase/storage-api:v1.19.0` | File and object storage | 5000 | `wget :5000/status` |
| `supabase-meta` | `supabase/postgres-meta:v0.100.0` | DB introspection API | 8080 | `wget :8080/health` |
| `supabase-studio` | `supabase/studio:*` | Visual DB admin UI | 3000 | — |
| `supabase-gateway` | Custom Nginx | API gateway + rate limiting | 8000 | `wget :8000/health` |
| `elsxglobal-app` | Custom Node.js | Next.js application server | 80 | `curl /api/health` |
| `elsxglobal-backup` | Custom bash | Nightly pg_dump + rotation | — | — |

**Network topology:**
- All 9 services share the internal `default` Docker network — communicate via service-name DNS.
- `supabase-gateway` and `elsxglobal-app` are additionally on the `coolify` network for Traefik routing.
- **No service has a `-p` host-port binding.** Coolify proxy handles all external traffic.

---

## 4. Quick Start (Local Dev)

### Prerequisites

| Tool | Minimum version |
|------|----------------|
| Node.js | 20+ |
| Docker Desktop | 24+ |
| Git | any |

### Steps

```bash
# 1. Clone
git clone https://github.com/shashankoppo/elsxglobal_website.git
cd elsxglobal_website

# 2. Copy environment template — defaults work for local Docker
cp .env.example .env

# 3. Install Node dependencies
npm install

# 4. Start the full stack (builds app image, starts all 9 services)
docker compose up --build

# App available at: http://localhost (after Coolify proxy)
# Studio available at: internal only (no public route)
```

> **First boot takes 2-5 minutes.** The startup sequence is enforced by healthchecks:
> `db healthy` -> `auth + rest healthy` -> `api-gw healthy` -> `app starts` -> migrations run.

### Local dev without Docker (frontend only)

```bash
cp .env.example .env.local
# Set NEXT_PUBLIC_SUPABASE_URL to your Supabase project URL
# Set NEXT_PUBLIC_SUPABASE_ANON_KEY to your anon key

npm run dev   # http://localhost:3000
```

---

## 5. Production Deployment (Coolify)

### One-time setup

**Step 1 — Add resource in Coolify**
1. Coolify -> Projects -> New Resource -> Docker Compose
2. Git source: `https://github.com/shashankoppo/elsxglobal_website.git` · branch `main`
3. Compose file: `docker-compose.yml`

**Step 2 — Set environment variables**
Copy every variable from [Section 6](#6-environment-variables-reference) into Coolify's Environment Variables panel.

**Step 3 — Set domain**
1. Coolify -> Resource -> Domains -> `www.elsxglobal.com` and `elsxglobal.com`
2. TLS: Let's Encrypt (auto)

**Step 4 — Deploy**
```
Coolify -> Deploy  (or push to main for auto-deploy)
```

**Step 5 — Bootstrap admin (first deploy only)**
See [Section 11](#11-admin-bootstrap-first-run).

### Zero-downtime upgrades

```bash
# Push to main — Coolify auto-deploys with rolling container restart.
# Migrations run automatically on each app boot (idempotent).
git push origin main
```

---

## 6. Environment Variables Reference

> Variables marked [REQUIRED] cause container failure if absent.
> Variables marked [SECRET] must NEVER appear in source code or git.

### Database

| Variable | Type | Description |
|----------|------|-------------|
| `POSTGRES_PASSWORD` | REQUIRED, SECRET | PostgreSQL superuser password. Set once — the compose file propagates it to all 9 services automatically. Must be >= 32 random hex chars. Generate with: `openssl rand -hex 32` |
| `POSTGRES_DB` | optional | Database name. Default: `postgres`. Do not change. |
| `POSTGRES_PORT` | optional | Internal PostgreSQL port. Default: `5432`. |

### Supabase JWT

| Variable | Type | Description |
|----------|------|-------------|
| `JWT_SECRET` | REQUIRED, SECRET | Signs all Supabase JWTs. Must be >= 32 chars random. Changing this invalidates all existing user sessions. Generate: `openssl rand -hex 32` |
| `JWT_EXPIRY` | optional | JWT lifetime in seconds. Default: `3600` (1 hour). |

### Supabase API Keys

The anon and service-role keys are JWTs signed with your `JWT_SECRET`. With the default JWT_SECRET, the default key values in `.env.example` work. If you change `JWT_SECRET`, regenerate both keys.

| Variable | Type | Description |
|----------|------|-------------|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | REQUIRED | Public anon JWT. Safe to expose in browser. Only grants the `anon` role. |
| `SUPABASE_SERVICE_ROLE_KEY` | REQUIRED, SECRET | Service role JWT. Bypasses RLS. Server-side only. NEVER expose to browser. |

### Application

| Variable | Type | Description |
|----------|------|-------------|
| `NEXT_PUBLIC_SITE_URL` | REQUIRED | Your public domain. No trailing slash. e.g. `https://www.elsxglobal.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | REQUIRED | For production: set to your PUBLIC domain (same as SITE_URL). Next.js rewrites proxy all Supabase traffic server-side. Do NOT use `http://api-gw:8000` — browsers cannot resolve internal Docker hostnames. |
| `API_EXTERNAL_URL` | optional | GoTrue external URL. Default: same as SITE_URL. |

### Security Secrets

| Variable | Type | Description |
|----------|------|-------------|
| `ADMIN_SECRET` | REQUIRED, SECRET | Header secret for `x-admin-secret` on internal admin calls. Generate: `openssl rand -hex 32` |
| `ADMIN_SETUP_SECRET` | FIRST-DEPLOY ONLY | One-time secret for `/api/admin-setup`. Remove from env after first admin is created. |
| `ACTION_GATEWAY_SECRET` | optional | Authenticates automated internal Action Gateway calls. |

### Payments (Razorpay)

| Variable | Type | Description |
|----------|------|-------------|
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | REQUIRED | Public Razorpay key ID. Baked into browser bundle at build time. Use `rzp_live_*` for production. |
| `RAZORPAY_KEY_SECRET` | REQUIRED, SECRET | Private Razorpay key secret. Server-side only. |
| `RAZORPAY_WEBHOOK_SECRET` | REQUIRED, SECRET | Signs incoming Razorpay webhooks. Configure this URL in Razorpay dashboard: `https://www.elsxglobal.com/api/webhooks/razorpay`. Enable events: `payment.captured`, `payment.failed`. |

---

## 7. Database: Design and Password Management

### Schemas

| Schema | Owner | Purpose |
|--------|-------|---------|
| `auth` | `supabase_auth_admin` | GoTrue: users, sessions, MFA, identities |
| `public` | `postgres` | All application business data |
| `storage` | `supabase_storage_admin` | Storage API: buckets, objects |
| `extensions` | `postgres` | Extension functions (uuid, crypto) |

### Internal Roles

| Role | Login | Purpose |
|------|-------|---------|
| `postgres` | yes | Superuser. Used by migrations and backup. |
| `supabase_auth_admin` | yes | GoTrue DB migrations. Password = POSTGRES_PASSWORD. |
| `supabase_storage_admin` | yes | Storage API access. Password = POSTGRES_PASSWORD. |
| `authenticator` | yes | PostgREST connects as this. Switches to `anon`/`authenticated` per JWT. |
| `anon` | no | Unauthenticated PostgREST requests. |
| `authenticated` | no | JWT-authenticated PostgREST requests. |
| `service_role` | no | Service-key PostgREST requests. Bypasses RLS. |

### Password Propagation

You set ONE `POSTGRES_PASSWORD` in Coolify. Compose propagates it:

```
POSTGRES_PASSWORD (set once in Coolify)
    +-- db service:       sets PG superuser password via initdb
    +-- auth service:     GOTRUE_DB_DATABASE_URL  (supabase_auth_admin)
    +-- rest service:     PGPASSWORD              (authenticator)
    +-- storage service:  DATABASE_URL            (supabase_storage_admin)
    +-- meta service:     PG_META_DB_PASSWORD     (postgres)
    +-- app service:      DATABASE_URL            (postgres, for migrations)
```

### Password Rotation (safe procedure)

```bash
# Step 1: Generate new password
NEW_PASS=$(openssl rand -hex 32)

# Step 2: Rotate IN THE RUNNING DATABASE FIRST
# (Do this BEFORE changing Coolify env — prevents lockout)
docker exec supabase-db psql -U postgres -c "
  ALTER ROLE postgres               WITH PASSWORD '$NEW_PASS';
  ALTER ROLE supabase_auth_admin    WITH PASSWORD '$NEW_PASS';
  ALTER ROLE supabase_storage_admin WITH PASSWORD '$NEW_PASS';
  ALTER ROLE authenticator          WITH PASSWORD '$NEW_PASS';
"

# Step 3: Update POSTGRES_PASSWORD in Coolify env vars
# Step 4: Trigger redeploy — all services pick up the new password
# Step 5: Verify: docker compose logs auth | grep connected
```

> WHY THIS ORDER: If you change the env first and redeploy, all services lose DB access during the window between container restart and DB password change. Rotating the DB password first means services continue working with the old password until the redeploy is complete.

### Row Level Security Model

| Role | Access |
|------|--------|
| `authenticated` | Only rows WHERE `user_id = auth.uid()` |
| `service_role` | Full table (bypasses RLS) — server-side only |
| `anon` | Read-only on public catalog tables |

---

## 8. Startup Sequence and Healthchecks

```
Step 1: supabase-db
  - pg_isready -U postgres
  - 60s start_period, 5s interval, 40 retries (~3.5 min max wait)
  |
  v HEALTHY
  |
Step 2 (parallel): supabase-auth  |  supabase-rest  |  supabase-meta
  - wget GoTrue /health           |  postgrest --ready   |  wget :8080/health
  - 30s start, 10s interval       |  15s start, 5s intvl |  15s start, 10s intvl
  |
  v ALL HEALTHY
  |
Step 3: supabase-storage  +  supabase-studio
  - wget :5000/status     |  depends on meta+auth healthy
  |
  v HEALTHY
  |
Step 4: supabase-gateway (Nginx)
  - depends on auth+rest HEALTHY
  - wget :8000/health
  - 20s start, 10s interval, 15 retries
  |
  v HEALTHY
  |
Step 5: elsxglobal-app
  - depends on db+api-gw HEALTHY
  - migrate.mjs runs -> applies pending migrations
  - next start -p 80
  - curl /api/health  (200 = healthy, 503 = degraded)
```

**Expected cold boot: 2-5 minutes** depending on server speed.

---

## 9. Security Hardening

### What is hardened

| Layer | Mechanism |
|-------|-----------|
| JWT verification | `supabase.auth.getUser()` — GoTrue network call that validates HMAC. Never local base64 decode for access control decisions. |
| Admin privilege | Checked via `app_metadata.role` (set by GoTrue admin API, uneditable by user). Never `user_metadata.role` (user-editable). |
| Admin setup endpoint | Requires `x-setup-secret` header + 409 if admin already exists. Returns 403 when secret not configured. |
| Razorpay HMAC | `crypto.timingSafeEqual()`. Null `razorpay_order_id` returns 400. Fulfilled orders: idempotent 200. |
| Health endpoint | Returns HTTP 503 when DB/auth degraded. No internal URLs or error strings in response body. |
| RLS | All user-data tables have RLS. `infrastructure_nodes` restricted to `service_role` only. |
| CSP headers | `Content-Security-Policy` on all responses. `object-src: none`. `base-uri: self`. |
| Rate limiting | Nginx: auth 30 req/min, API 300 req/min per IP. |
| Atomic fulfillment | `claim_order_for_fulfillment()` PG function ensures only one worker can process a payment. |
| API key bypass removed | `vh_live_*` / `vh_test_*` demo key bypass deleted. All keys must be in DB. |

### Pre-launch security checklist

- [ ] `JWT_SECRET` is a random 64-char hex string (NOT the default from .env.example)
- [ ] `POSTGRES_PASSWORD` is a random 32+ char hex string (NOT the default)
- [ ] `ADMIN_SECRET` is set
- [ ] `ADMIN_SETUP_SECRET` was used ONCE and then REMOVED from env
- [ ] `RAZORPAY_KEY_SECRET` is your LIVE key (not test)
- [ ] `RAZORPAY_WEBHOOK_SECRET` is your live webhook secret
- [ ] Razorpay webhook URL is registered: `https://www.elsxglobal.com/api/webhooks/razorpay`
- [ ] `NEXT_PUBLIC_SUPABASE_URL` is your PUBLIC domain (not http://api-gw:8000)
- [ ] Supabase Studio has NO public Coolify domain assigned
- [ ] `PG_META_CRYPTO_KEY` changed from the default

---

## 10. Payment Flow

```
Customer fills checkout form
  |
  v POST /api/checkout/create
  Creates hosting_order { status: "pending", razorpay_order_id: "rzp_..." }
  |
  v Razorpay modal shown to customer
  Customer completes payment
  |
  v TWO PATHS FIRE CONCURRENTLY:
  |
  +-- PATH A: Browser -> POST /api/razorpay/verify
  |     Verifies HMAC signature
  |     Calls: claim_order_for_fulfillment(order_id) [ATOMIC SQL]
  |
  +-- PATH B: Razorpay server -> POST /api/webhooks/razorpay
        Verifies HMAC signature (timingSafeEqual)
        Calls: claim_order_for_fulfillment(order_id) [ATOMIC SQL]

  claim_order_for_fulfillment():
    UPDATE hosting_orders
    SET status = 'provisioning', payment_status = 'paid'
    WHERE id = $1 AND status IN ('pending', 'processing')
    RETURNING *
    -- Returns the row if this worker claimed it; NULL if another got there first.

  Winner creates hosting_service record -> invoice -> responds to caller
  Loser receives NULL from function -> returns {success: true, message: "already fulfilled"}
  |
  v Service appears in customer /portal
```

---

## 11. Admin Bootstrap (First-Run)

The `/api/admin-setup` endpoint is a one-time bootstrapper. It is protected by a setup secret and self-locks after the first admin is created.

```bash
# Step 1: Generate a one-time secret
SETUP_SECRET=$(openssl rand -hex 32)

# Step 2: Set it in Coolify env as ADMIN_SETUP_SECRET, then redeploy.

# Step 3: Bootstrap the admin account
curl -X POST https://www.elsxglobal.com/api/admin-setup \
  -H "Content-Type: application/json" \
  -H "x-setup-secret: $SETUP_SECRET" \
  -d '{
    "action": "setup",
    "email": "admin@yourdomain.com",
    "password": "Your!Strong!Password!1",
    "name": "Master Admin"
  }'

# Expected: { "success": true }

# Step 4: IMMEDIATELY remove ADMIN_SETUP_SECRET from Coolify env.
# Trigger redeploy. The endpoint now returns 403 (secret not set).
# A second call with the secret would return 409 (admin already exists).
```

---

## 12. Backup and Recovery

### Automated nightly backup

The `backup` service runs `scripts/backup.sh` and stores dumps in the `backup_data` Docker named volume.

```bash
# View backup status
docker compose logs backup

# Trigger a manual backup now
docker exec elsxglobal-backup /app/scripts/backup.sh --name manual

# List backups
docker exec elsxglobal-backup ls -lh /opt/elsxglobal/backups/

# Download a backup to your local machine
docker cp elsxglobal-backup:/opt/elsxglobal/backups/FILENAME.dump ./FILENAME.dump
```

### Disaster recovery

```bash
# 1. Start only the database
docker compose up db -d

# 2. Wait for healthy
docker compose ps db

# 3. Restore
docker exec -i supabase-db pg_restore \
  -U postgres -d postgres \
  --clean --if-exists \
  < /path/to/backup.dump

# 4. Start all other services
docker compose up -d
```

---

## 13. Troubleshooting Runbook

### App returns 503

```bash
# 1. Check the health endpoint for which subsystem is failing
curl https://www.elsxglobal.com/api/health

# 2. Check container states
docker compose ps

# 3. Check the failing service logs
docker compose logs auth --tail=50
docker compose logs db --tail=50
```

### "supabase_auth_admin: password authentication failed"

The DB volume was initialized with a different password than the current `POSTGRES_PASSWORD`.

```bash
# Fix: rotate the DB password FIRST (before changing env)
docker exec supabase-db psql -U postgres -c \
  "ALTER ROLE supabase_auth_admin WITH PASSWORD 'YOUR_NEW_POSTGRES_PASSWORD';"
# Then update POSTGRES_PASSWORD in Coolify and redeploy.
```

### Portal login not working (browser)

`NEXT_PUBLIC_SUPABASE_URL` is probably set to `http://api-gw:8000` — a Docker-internal hostname the browser cannot reach. Set it to your public domain in Coolify env, then trigger a redeploy (this var is baked into the Next.js browser bundle at build time).

### Migrations not applying

```bash
# Check migration runner logs
docker compose logs app | grep -i migration

# Check applied migrations in DB
docker exec supabase-db psql -U postgres -d postgres \
  -c "SELECT version, name, applied_at FROM public._supabase_migrations ORDER BY applied_at;"

# Run migrations manually
docker exec elsxglobal-app node /app/scripts/migrate.mjs
```

### Payment webhook not arriving

1. Verify Razorpay dashboard webhook URL: `https://www.elsxglobal.com/api/webhooks/razorpay`
2. Verify `RAZORPAY_WEBHOOK_SECRET` matches what Razorpay dashboard shows
3. Check logs: `docker compose logs app | grep -i webhook`

### PostgREST schema cache stale (new columns not visible via API)

```bash
docker exec supabase-db psql -U postgres \
  -c "NOTIFY pgrst, 'reload schema';"
```

---

## 14. Database Migration Guide

### Naming convention

All migration files must follow: `YYYYMMDDHHMMSS_short_description.sql` (UTC timestamp)

Example: `20261129120000_add_cloud_databases_table.sql`

### Every migration must follow these rules

1. `CREATE TABLE` -> always use `IF NOT EXISTS`
2. `CREATE INDEX` -> always use `IF NOT EXISTS`
3. `CREATE POLICY` -> prefix each with `DROP POLICY IF EXISTS "name" ON table;`
4. `ALTER TABLE ADD COLUMN` -> always use `IF NOT EXISTS`
5. NEVER write `confirmed_at` directly in INSERT or UPDATE — it is `GENERATED ALWAYS AS` in GoTrue >= v2.197.0
6. Enable RLS on every new user-data table: `ALTER TABLE t ENABLE ROW LEVEL SECURITY;`
7. Create policies for all relevant roles immediately after enabling RLS

### Adding a migration

```bash
# Create the file
touch supabase/migrations/$(date -u +%Y%m%d%H%M%S)_your_description.sql

# Write idempotent SQL
# Commit and push
git add supabase/migrations/
git commit -m "feat(db): your description"
git push origin main

# Coolify auto-deploys. migrate.mjs applies the new migration on next app boot.
```

---

## 15. Contributing and Code Standards

### Before every commit

```bash
npm run typecheck             # 0 TypeScript errors
npm run test                  # all 25+ tests pass
npm run lint                  # 0 lint errors
node tools/contact-guard.mjs  # 0 contact-info violations
```

### Code standards

| Standard | Rule |
|----------|------|
| **Auth** | Always use `supabase.auth.getUser()`. Never base64-decode JWT for access control. |
| **Privilege checks** | Check `app_metadata.role` only. Never `user_metadata.role` (user-editable, unsafe). |
| **Secrets** | No hardcoded secrets in source. All from `process.env.*`. |
| **Error responses** | No internal URLs, stack traces, or raw DB errors in public API responses. |
| **Migrations** | All DDL is idempotent (safe to run multiple times on existing DB). |
| **TypeScript** | Strict mode. No `any` without explicit justification comment. |
| **API responses** | Use `ok()` / `err()` from `lib/core/api-response.ts`. Consistent shape. |

---

## 16. Quick Reference Commands

```bash
# Start the full stack
docker compose up -d --build

# View all logs
docker compose logs -f

# View specific service logs
docker compose logs -f app
docker compose logs -f auth

# Access PostgreSQL directly
docker exec -it supabase-db psql -U postgres

# Check which migrations have been applied
docker exec supabase-db psql -U postgres -d postgres \
  -c "SELECT version, name, applied_at FROM public._supabase_migrations ORDER BY applied_at DESC LIMIT 10;"

# Run migrations manually
docker exec elsxglobal-app node /app/scripts/migrate.mjs

# Reload PostgREST schema cache (after adding columns)
docker exec supabase-db psql -U postgres -c "NOTIFY pgrst, 'reload schema';"

# Manual backup
docker exec elsxglobal-backup /app/scripts/backup.sh --name manual

# Full CI check (before push)
npm run typecheck && npm run test && npm run lint && node tools/contact-guard.mjs

# Zero-downtime deploy
git push origin main
```
