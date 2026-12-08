# Database bootstrap — production standard

Last updated: 2026-12-08

## Goals

1. **Idempotent boots** — every app start can re-run migrations safely  
2. **No half-applied schema** — migration SQL + version row commit together  
3. **Self-heal critical tables** — admin/billing settings recreate if missing  
4. **PostgREST-ready** — grants + `NOTIFY pgrst, 'reload schema'` after changes  
5. **Never touch `auth.users.confirmed_at`** — GoTrue ≥ 2.197 generates it  

## Apply path

```
db healthy → migrate.mjs → assertCriticalSchema → NOTIFY pgrst → Next.js start
```

| Step | Owner |
|------|--------|
| Role/password sync | `scripts/migrate.mjs` `ensureServiceRoles()` |
| Ordered SQL files | `supabase/migrations/*.sql` |
| Atomic apply+record | `applyMigrationAtomic()` (direct PG) |
| Critical assert | `payment_settings`, `site_settings`, `hosting_*`, `admin_users`, `claim_order_for_fulfillment` |
| Runtime ensure | `ensurePaymentSettingsTable` / `ensureSiteSettingsTable` in admin API |

## Critical recovery migrations

| File | Role |
|------|------|
| `20261208140000_ensure_payment_settings_table.sql` | Payment SoT table + grants |
| `20261208143000_industry_schema_bootstrap.sql` | site_settings, claim fn, grant matrix, tax FK align |
| `20261208150000_schema_harden_advanced.sql` | Policy DROP-first, provisioning_settings, claim+RLS, grants |

## Health contract

`GET /api/health` returns:

- `database.status` / `auth.status` — liveness (drives HTTP 200/503)
- `schema.ready` — critical tables + `claim_order_for_fulfillment` present
- `schema.healed` — true when health probe auto-created missing settings tables
- `schema.missingCount` — count only (no table names leaked)

## Coolify / ops checklist

1. Set `POSTGRES_PASSWORD` once; never rely on compose defaults in prod  
2. Prefer `MIGRATIONS_STRICT=true` after the stack is known-good  
3. Keep `DATABASE_URL=...@db:5432/...` (Compose service name, not `supabase-db`)  
4. Keep server `SUPABASE_URL=http://api-gw:8000` (never public hairpin)  
5. After deploy: `/api/health` → `database.status=connected`  
6. Admin → Payment Settings → Save (self-heals table if needed)  

## CI

```bash
node tools/migration-guard.mjs   # blocks confirmed_at writes; warns on policy/index hygiene
npm run migrate                  # local/docker only — needs DATABASE_URL
```

## Adding a migration

1. Name: `YYYYMMDDHHMMSS_description.sql` (UTC)  
2. `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`  
3. `DROP POLICY IF EXISTS "name"` before `CREATE POLICY`  
4. `ENABLE ROW LEVEL SECURITY` + policies for roles that need access  
5. Explicit `GRANT` to `service_role` / `authenticator` for API tables  
6. End with `NOTIFY pgrst, 'reload schema'` when exposing new relations  
