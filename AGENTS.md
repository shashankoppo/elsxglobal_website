# AGENTS.md — ELSxGlobal + VaultHost AI Context

> This file is the MASTER CONTEXT for every AI assistant, human engineer, or automated
> agent working on this codebase. Read it fully before making ANY change.
> It is updated with every significant architectural decision.
> Last updated: 2026-11-28

---

## HOW TO READ THIS FILE

```
Priority 1 — NON-NEGOTIABLE INVARIANTS (never violate these)
Priority 2 — ARCHITECTURAL DECISIONS (understand before changing)
Priority 3 — PATTERNS AND CONVENTIONS (follow always)
Priority 4 — WHAT IS BROKEN / OPEN WORK (do not duplicate effort)
```

---

## 1. WHAT IS THIS SYSTEM

A self-hosted, production-grade SaaS platform for managed hosting and cloud services
under the ELSxGlobal brand. Runs on a single server via Docker Compose, managed by Coolify.

```
Single Server
  ├── Coolify (process manager + reverse proxy + TLS)
  │   └── docker-compose.yml (9 services)
  │       ├── supabase-db          PostgreSQL 17 — all persistent data
  │       ├── supabase-auth        GoTrue v2.197 — authentication, JWT
  │       ├── supabase-rest        PostgREST v14 — auto-REST API over PG
  │       ├── supabase-storage     Storage API — file uploads
  │       ├── supabase-meta        Postgres Meta — DB introspection
  │       ├── supabase-studio      Supabase Studio UI
  │       ├── supabase-gateway     Nginx — API gateway + rate limiting
  │       ├── elsxglobal-app       Next.js 14 — full-stack app
  │       └── elsxglobal-backup    bash — nightly pg_dump
  └── GitHub (shashankoppo/elsxglobal_website, branch: main)
```

---

## 2. NON-NEGOTIABLE SECURITY INVARIANTS

BREAKING ANY OF THESE IS AN AUTOMATIC REJECT. NO EXCEPTIONS.

### 2.1 — JWT Authentication
```
RULE: All auth decisions use supabase.auth.getUser() ONLY.
WHY:  It makes a network call to GoTrue which verifies the HMAC signature.
      Local base64 decode of a JWT does NOT verify the signature.
      An attacker can forge claims by crafting a base64-encoded payload.

DO:   const { data: { user }, error } = await supabase.auth.getUser()
      if (error || !user) return unauthorized()

NEVER:
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString())
  if (payload.role === 'admin') ...  // ← FORGEABLE. REJECT.
```

### 2.2 — Privilege Source
```
RULE: Admin role is ONLY read from user.app_metadata.role
WHY:  app_metadata is set by GoTrue admin API (server-side, read-only for user)
      user_metadata is editable by any authenticated user via updateUser()

DO:   user.app_metadata?.role === 'admin'   // ← correct

NEVER:
  user.user_metadata?.role === 'admin'      // ← user-editable. FORGEABLE. REJECT.
```

### 2.3 — Timing-safe comparisons
```
RULE: All secret/token comparisons use crypto.timingSafeEqual()
WHY:  String === comparison leaks info via timing (attacker can measure response time
      to guess prefix characters of a secret byte by byte)

DO:
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return forbidden()
```

### 2.4 — Error responses
```
RULE: Public API responses NEVER contain:
  - Internal hostnames (api-gw:8000, supabase-db:5432)
  - Raw PG error messages (column "foo" of relation "bar" does not exist)
  - Stack traces
  - Internal service URLs

DO:   return { error: 'Payment processing failed. Contact support.' }
NEVER: return { error: pgError.message }  // leaks schema info
```

### 2.5 — Atomic fulfillment
```
RULE: Order fulfillment MUST use claim_order_for_fulfillment() DB function.
WHY:  /razorpay/verify (browser) and /webhooks/razorpay (Razorpay server) fire
      simultaneously. Without atomic claim, both workers provision the same order.

DO:
  const { data: claimed } = await supabase.rpc('claim_order_for_fulfillment', { p_order_id })
  if (!claimed) return { success: true, message: 'already fulfilled' }  // idempotent

NEVER:
  // read-then-write pattern — race condition:
  const order = await supabase.from('hosting_orders').select().eq('id', id).single()
  if (order.status === 'pending') {
    await supabase.from('hosting_orders').update({ status: 'provisioning' })...  // RACE
  }
```

---

## 3. ARCHITECTURAL DECISIONS

### 3.1 — Single Plan Source of Truth
```
FILE: lib/platform/plan-registry.ts

All VaultHost plans (IDs, names, prices, features) are defined ONCE here.
No plan data should exist anywhere else.

PRICES: Stored as PAISE (integer). 1 INR = 100 paise.
        price_monthly_paise: 148000  →  ₹1,480/month
        NEVER use floats. NEVER store rupees directly.

SYNC:   node tools/sync-plans.mjs --write  → generates DB migration
        node tools/sync-plans.mjs --check  → CI validation

HOW TO ADD A PLAN:
  1. Add PlanDefinition to PLAN_REGISTRY in lib/platform/plan-registry.ts
  2. node tools/sync-plans.mjs --write
  3. commit + push → auto-deployed

HOW TO CHANGE A PRICE:
  1. Edit price_monthly_paise or price_annual_paise
  2. node tools/sync-plans.mjs --write
  3. commit + push

NEVER:
  - Hardcode a plan in a SQL migration manually
  - Hardcode a plan in a component or API route
  - Duplicate plan data in any other file
```

### 3.2 — Database Password Architecture
```
ONE variable: POSTGRES_PASSWORD (set once in Coolify)
Propagated automatically to all 9 services by docker-compose.yml

ROTATION PROCEDURE (safe):
  Step 1: ALTER ROLE in running DB FIRST (before env change)
  Step 2: Update POSTGRES_PASSWORD in Coolify
  Step 3: Trigger redeploy

WHY THIS ORDER: Changing env first causes all services to lose DB access
                during the restart window. Rotating DB first means old password
                still works until new containers come up with new password.
```

### 3.3 — Next.js Public URL Architecture
```
NEXT_PUBLIC_SUPABASE_URL is baked into the browser bundle at Docker BUILD time.

For production: MUST be the public domain (https://www.elsxglobal.com)
For local dev:  http://api-gw:8000

CHANGING THIS requires a full image rebuild, not just a container restart.
Set it in Coolify BEFORE triggering a build.

WHY: Next.js NEXT_PUBLIC_ variables are replaced inline in the JS bundle
     during `next build`. The browser cannot resolve Docker-internal hostnames.
```

### 3.4 — Migration System
```
RUNNER:  scripts/migrate.mjs (runs on every app container boot)
PATTERN: Tracks applied migrations in public._supabase_migrations table

RULES (every migration must follow):
  - Filename: YYYYMMDDHHMMSS_description.sql (UTC timestamp)
  - CREATE TABLE    → IF NOT EXISTS
  - CREATE INDEX    → IF NOT EXISTS
  - CREATE POLICY   → DROP POLICY IF EXISTS "name" ON table; first
  - ALTER TABLE ADD COLUMN → IF NOT EXISTS
  - NEVER write confirmed_at (GENERATED ALWAYS in GoTrue ≥ v2.197 → throws 428C9)
  - ENABLE ROW LEVEL SECURITY on every new user-data table
  - Create policies for all roles immediately after enabling RLS
```

### 3.5 — Action Gateway
```
PATH:    /api/action-gateway/*
PURPOSE: Dual-control approval system for irreversible/destructive operations

TIERS:
  Tier 1 — Low risk: auto-approved, audit-logged
  Tier 2 — Medium risk: requires explicit admin approval (button in admin panel)
  Tier 3 — Critical: requires two separate admin approvals (dual-control)

AUTH: Requires JWT session. Approvals mutations require isMasterAdmin().
STATE: PostgreSQL persistence (action_gateway_* tables) + in-memory mirror.

ORCHESTRATION (billing fulfillment — separate plane):
  Entry: lib/orchestration → fulfillOrder (+ lifecycle state machine)
  Modes: FULFILLMENT_MODE=manual (default) | auto (+ active infrastructure_nodes)
  Manual: admin credential delivery / create-manual-service
  Auto: ProvisioningEngine adapters (Proxmox / Hestia / Ptero / CyberPanel)
  Coupons & wallet credits commit ONLY after atomic claim (never at checkout create).
  Meter writers: lib/orchestration/usageMeter → usage_records (POST /api/platform/meter)
  Staff RBAC: app_metadata role/admin_role via lib/billing/adminPrivilege
```

### 3.6 — Startup Sequence
```
db HEALTHY  →  auth HEALTHY + rest HEALTHY  →  api-gw HEALTHY  →  app starts

Cold boot: 2-5 minutes. The healthcheck chain enforces this order strictly.
App will not start until api-gw is healthy (confirmed auth + rest are ready).
Migrations run on EVERY app boot (idempotent — safe to run multiple times).
```

---

## 4. CODE PATTERNS — ALWAYS FOLLOW THESE

### 4.1 — API Response Shape
```typescript
// USE lib/core/api-response.ts helpers:
import { ok, err, unauthorized, forbidden, notFound } from '@/lib/core/api-response'

// Success
return ok({ service_id: 'abc123' })                    // { data: ..., error: null }

// Error
return err('Payment failed', 400)                      // { data: null, error: ... }
return unauthorized()                                  // 401 JSON
return forbidden()                                     // 403 JSON
return notFound()                                      // 404 JSON
```

### 4.2 — Supabase Client Usage
```typescript
// Server Components / Route Handlers → user-scoped (respects RLS)
import { createServerClient } from '@supabase/ssr'
// Set up with request cookies. User can only see their own data.

// Server-side service operations (provisioning, fulfillment) → service role
import { createClient } from '@supabase/supabase-js'
const supabaseAdmin = createClient(url, SERVICE_ROLE_KEY)
// NEVER expose service role key to browser. NEVER send it in a response.

// Client Components → anon client (pre-auth) or session client (post-auth)
import { createBrowserClient } from '@supabase/ssr'
```

### 4.3 — Plan Lookup
```typescript
// CORRECT: use plan-registry
import { getPlan, PLAN_MAP, validatePlanForOrder } from '@/lib/platform/plan-registry'

const plan = getPlan('vps-standard')       // O(1) lookup
const { valid, error } = validatePlanForOrder('vps-pro', 'annual')

// WRONG: hardcoding plan data anywhere
const price = 2960  // ← where does this come from? HOW DOES IT STAY IN SYNC?
```

### 4.4 — Contact Information
```typescript
// CORRECT: always from lib/contact.ts
import { CONTACT } from '@/lib/contact'
// Use CONTACT.phone, CONTACT.email, CONTACT.whatsapp

// WRONG: hardcoded anywhere
const phone = '+91 72475 58873'  // ← will drift. Use CONTACT.phone.
```

### 4.5 — TypeScript Standards
```typescript
// No any without justification comment
const data: any // ← reject
const data: any /* PostgREST returns untyped JSON — TODO: generate types */ // ← acceptable

// All env vars accessed via process.env.KEY ?? 'fallback'
// No optional chaining on required vars — throw explicitly:
const secret = process.env.ADMIN_SECRET
if (!secret) throw new Error('ADMIN_SECRET environment variable is required')
```

---

## 5. FILE OWNERSHIP MAP

Each file "owner" has exclusive write rights. Cross-ownership changes need a review note.

```
DOMAIN          OWNS (write)
─────────────── ─────────────────────────────────────────────────────────
Auth/Security   middleware.ts, app/api/admin-setup/route.ts
                app/api/health/route.ts
Billing         lib/billing/orderFulfillment.ts
                app/api/razorpay/*, app/api/webhooks/razorpay/*
                app/api/checkout/*
Plans           lib/platform/plan-registry.ts (ONLY)
                tools/sync-plans.mjs
                supabase/migrations/*_sync_plans.sql (GENERATED — do not edit)
Database        supabase/migrations/*.sql (all except sync_plans — generated)
                scripts/migrate.mjs
Cloud APIs      app/api/cloud/*
Infrastructure  docker-compose.yml, Dockerfile, supabase/gateway/nginx.conf
                scripts/entrypoint.sh, scripts/backup.sh
Docs            README.md, SECURITY.md, AGENTS.md, docs/**
Contact         lib/contact.ts (ONLY — never hardcode contact elsewhere)
```

---

## 6. WHAT IS CURRENTLY BROKEN / OPEN WORK

Each item has a priority: P0 (fix before next deploy) | P1 (this sprint) | P2 (backlog)

### Deployment Verification (before / after EVERY deploy or update)
- **Pre-flight:** `npm run validate-prod` (or `node tools/validate-env.mjs --prod`) — verifies secrets, JWT key signatures, public Supabase URL, and Razorpay configuration.
- **Post-deploy:** `npm run smoke-test -- https://www.elsxglobal.com` — verifies `/api/health`, SSR routes, Auth proxy, and 401/403 guards.
- **B-03 [DEPLOY ACTION]:** Set `NEXT_PUBLIC_SUPABASE_URL` to your public HTTPS domain in Coolify BEFORE triggering image build.

### Resolved in Hardening Pass
- ~~B-01~~ `nginx.conf` + `next.config.js`: Added `/realtime/v1/` WebSocket upgrade route & rewrite.
- ~~B-02 / B-07~~ `20261129120000_action_gateway_persistence.sql` + `lib/action-gateway/{gateway,audit-logger}.ts`: PostgreSQL persistence wired for pending approvals, confirmation tokens, step-up challenges, and aligned audit logs.
- ~~B-04 / B-08~~ `lib/supabase/server.ts` + `auth-helpers.ts`: Replaced service-role default with `createUserScopedClient()` (RLS enforced) + `createServiceClient()` (admin-only); moved `tenant_id` / `role` reads to `app_metadata`.

### P1 / P2 — Open Content & Ops Backlog

| ID | Location | Issue | Fix / Next Step |
|----|----------|-------|-----------------|
| ~~B-05~~ | F-02 | ~~Mumbai/Dubai placeholders~~ | Shipped — `lib/locations/registry.ts` + CONTACT phones |
| ~~B-06~~ | F-04 | ~~Unsourced headline numbers~~ | Shipped — retired ₹2,400Cr+; claims use verified/estimated/target only |
| ~~B-09~~ | `docker-compose.yml` (`studio`) | ~~No healthcheck on Studio container~~ | Resolved — node HTTP healthcheck on Studio |
| ~~B-10~~ | F-06 | ~~Simulated status page~~ | Resolved — `/api/status` live probes + status page wired |
| ~~P-free~~ | plan-registry + cloud-pricing | ~~Free edge/tunnel/storage/AI SKUs~~ | Retired; paid Starters + retainers; see `docs/audit/hyperscaler-ops-gap-2026-03.md` |
| ~~A-01~~ | Admin RBAC | ~~Multi-role admin (billing/support/ops)~~ | Shipped — roles + action guards; org IAM still open |
| ~~A-02 / S-01~~ | GST export | ~~Demo/sample GSTR rows~~ | Shipped — `export-gstr1` from `hosting_invoices` + `tax_records` (empty ≠ fake) |
| ~~A-03~~ | Usage writers | ~~Meter Workers/Storage/Tunnel~~ | Shipped — writers + `/api/platform/meter` + hourly collect + registry rates |
| ~~D-05~~ | Admin promote | ~~app_metadata mirror~~ | Shipped — `set-admin-role` / `revoke-admin` via GoTrue admin API |
| O-02 | Nodes / fulfillment | Mode honesty | Shipped — `get-fulfillment-plane` + admin Nodes banner |
| ~~A-04~~ | Support SLA | first_response_at / resolved_at | Shipped — clocks + breach badge + reopen clears resolved_at |
| ~~A-05~~ | Customer 360 | Deep joins | Shipped — order tree + credit notes + org/IAM/reseller |
| ~~A-06~~ | Credit notes | After exceptional refund | Shipped — invoice_id link + list-credit-notes |
| ~~H-03~~ | Org IAM | Agency accounts | Shipped — organizations + members + portal/admin |
| ~~N-01~~ | Renewals cron | Daily collector | Shipped — `notification-collect.mjs` + cron-setup + date coalesce |
| ~~N-02~~ | Credential delivery UI | Admin deliver path | Shipped — Deliver credentials + mail/notify sync |
| ~~N-03~~ | Support macros/CSAT | Ops templates + rating | Shipped — macros table + CSAT on resolve |
| ~~N-04~~ | Web push / SMS | Channel completion | Shipped — VAPID/Twilio optional paths |

### Ops still required on Coolify (not code)
- Redeploy latest `main`; set SMTP on **auth** + **app**; `ENABLE_EMAIL_AUTOCONFIRM=false`
- Host cron: `bash scripts/cron-setup.sh` (meter + daily notifications)
- Optional: `GUACAMOLE_PUBLIC_URL`, `VAPID_*`, `TWILIO_*`
- `npm run validate-prod` then `npm run smoke-test -- https://www.elsxglobal.com`

---

## 7. ENVIRONMENT VARIABLES — QUICK REFERENCE

```
[REQUIRED] = container fails without it
[SECRET]   = never log, never expose to browser
[BUILD]    = baked into image at build time, requires rebuild to change

POSTGRES_PASSWORD       [REQUIRED][SECRET]  DB password, propagates to all 9 services
JWT_SECRET              [REQUIRED][SECRET]  Signs all JWTs
NEXT_PUBLIC_SUPABASE_ANON_KEY  [REQUIRED]  Public JWT (anon role)
SUPABASE_SERVICE_ROLE_KEY      [REQUIRED][SECRET]  Service JWT (bypasses RLS)
NEXT_PUBLIC_SUPABASE_URL       [REQUIRED][BUILD]   Public domain for browser
NEXT_PUBLIC_SITE_URL           [REQUIRED][BUILD]   Public domain
ADMIN_SECRET            [REQUIRED][SECRET]  x-admin-secret header validation
ADMIN_SETUP_SECRET      [FIRST-DEPLOY ONLY] One-time bootstrap, remove after use
RAZORPAY_KEY_SECRET     [REQUIRED][SECRET]  Razorpay private key
RAZORPAY_WEBHOOK_SECRET [REQUIRED][SECRET]  Razorpay webhook signing secret
NEXT_PUBLIC_RAZORPAY_KEY_ID   [REQUIRED][BUILD]   Razorpay public key
```

---

## 8. TOOLCHAIN — COMMANDS

```bash
# Development
npm run dev             # Next.js dev server :3000
docker compose up -d    # Full stack (9 services)

# Quality Gates (run before every push)
npm run typecheck       # tsc --noEmit (must be 0 errors)
npm run test            # vitest run (must be 25/25)
npm run lint            # next lint (must be 0 errors)
node tools/contact-guard.mjs  # 0 contact-info violations
node tools/migration-guard.mjs # no confirmed_at writes; policy hygiene

# Plan Management
# See also: docs/ops/database-bootstrap.md
node tools/sync-plans.mjs --write   # generate DB migration from registry
node tools/sync-plans.mjs --check   # validate DB matches registry
node tools/sync-plans.mjs --diff    # show what has drifted

# Database
docker exec -it supabase-db psql -U postgres
docker exec elsxglobal-app node /app/scripts/migrate.mjs
docker exec supabase-db psql -U postgres -c "NOTIFY pgrst, 'reload schema';"

# Backup
docker exec elsxglobal-backup /app/scripts/backup.sh --name manual

# Deploy
git push origin main   # Coolify auto-deploys
```

---

## 9. FOUNDER RULES (binding — not for AI to override)

```
1. Contact details:
   Phone:   +91 72475 58873 (primary), +91 87704 22622
   Email:   support@evolucentsphere.com
   Source:  evolucentsphere.com parent brand
   Import:  ALWAYS from lib/contact.ts — never hardcode

2. Pricing:
   VaultHost is PREMIUM, never budget.
   NEVER market as "3-5% below AWS/Azure/GCP" — Founder veto.
   Lead with: data sovereignty, INR+GST billing, local engineering support.

3. Claims:
 Numbers must be in lib/claims/ with status: verified|estimated|target|roadmap|retired
 NEVER invent logos, quotes, or case study client names.
 NEVER use an "attested" / "founder-attested" status.
 Legal: "ISO 27001-aligned" not "ISO 27001 Certified".
 Payments: "PCI-DSS compliant payment processing via Razorpay" (Razorpay is certified).

4. Locations:
 Offices live in lib/locations/registry.ts. Agents may update content.
 Contact fields must always use lib/contact.ts values.

5. Deployment:
   Single OCI image. One docker-compose.yml. One /api/health contract.
   Coolify + Docker Compose on Debian/Ubuntu are equal paths.
```

---

## 10. AGENT EXECUTION RULES

```
ONE agent = ONE concern = ONE PR (< 400 changed lines)
Conventional commit prefixes: feat | fix | docs | chore | refactor | perf | test | ci

Finding IDs: cite in every commit that addresses an audit finding
  git commit -m "fix(security): remove unsigned JWT fallback (fixes B-01, audit F-08)"

Before ANY change:
  1. Read AGENTS.md (this file) fully
  2. Run the full quality gate: npm run typecheck && npm run test
  3. If changing plans: node tools/sync-plans.mjs --write
  4. If changing DB schema: write idempotent migration with IF NOT EXISTS

After ANY change:
  1. npm run typecheck && npm run test && npm run lint && node tools/contact-guard.mjs
  2. If plan changes: node tools/sync-plans.mjs --check
  3. Commit with conventional message
  4. Push
```

---

## 11. DATABASE SCHEMA — KEY TABLES

```sql
-- User-facing business tables (all have RLS)
public.hosting_plans     -- Plan catalog (source: plan-registry.ts → sync-plans.mjs)
public.hosting_orders    -- Purchase orders (status: pending→provisioning→active)
public.hosting_services  -- Provisioned services (linked to orders)
public.hosting_invoices  -- Invoice records per order
public.api_keys          -- API key management
public.api_key_usage     -- Per-request usage log
public.cloud_databases   -- Managed database instances
public.cloud_containers  -- VaultContainers namespaces
public.cloud_tunnels     -- VaultTunnel instances
public.cloud_pages_projects  -- VaultPages projects

-- Service/admin tables (service_role only)
public.admin_users           -- Admin user registry
public.infrastructure_nodes  -- Hypervisor/node registry (service_role only)
public.action_gateway_logs   -- Audit trail for Action Gateway

-- Auth (GoTrue managed — do not modify directly)
auth.users           -- User accounts
auth.sessions        -- Active sessions
auth.refresh_tokens  -- JWT refresh tokens

-- Supabase internal
public._supabase_migrations  -- Applied migrations tracker (migrate.mjs writes here)
```

---

## 12. PAYMENT FLOW — TRACE

```
1. Customer → POST /api/checkout/create
   Creates: hosting_orders { status: 'pending', razorpay_order_id: 'rzp_...' }
   Creates: Razorpay order via Razorpay API
   Returns: { razorpay_order_id, amount, currency } to browser

2. Browser → Razorpay modal → customer pays

3. TWO PATHS FIRE CONCURRENTLY (normal, by design):

   PATH A: Browser → POST /api/razorpay/verify
     - Verifies HMAC(razorpay_order_id + razorpay_payment_id, KEY_SECRET)
     - Calls claim_order_for_fulfillment(order_id) → atomic SQL

   PATH B: Razorpay → POST /api/webhooks/razorpay
     - Verifies HMAC of full payload with WEBHOOK_SECRET (timingSafeEqual)
     - Calls claim_order_for_fulfillment(order_id) → atomic SQL

4. claim_order_for_fulfillment(order_id):
 UPDATE hosting_orders
 SET status='provisioning', payment_status='paid'
 WHERE id=$1 AND status IN ('pending','pending_payment','processing')
 RETURNING *
 → Returns row if claimed; NULL if already claimed by other worker
 Coupons/credits commit ONLY after successful claim (never at checkout create).

5. Winner: creates hosting_service + invoice + sends email
   Loser: returns { success: true, message: 'already fulfilled' }

6. Customer sees service in /portal
```
