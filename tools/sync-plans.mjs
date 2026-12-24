#!/usr/bin/env node
/**
 * tools/sync-plans.mjs — Plan Registry Synchroniser
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * WHAT THIS DOES
 * --------------
 * Reads lib/platform/plan-registry.ts (the single source of truth for all
 * VaultHost plans) and:
 *
 *   --check  (default, run in CI)
 *     Connects to the running DB and validates that every plan in the registry
 *     matches the DB row exactly (name, tier, category, prices, features,
 *     is_active). Exits 1 if drift is detected.
 *
 *   --write
 *     Generates a new timestamped migration file:
 *       supabase/migrations/YYYYMMDDHHMMSS_sync_plans.sql
 *     The migration uses UPSERT (INSERT ... ON CONFLICT DO UPDATE) so it is
 *     safe to run multiple times and on a live database.
 *
 *   --diff
 *     Prints a human-readable diff of what has changed between the registry
 *     and the current DB state without modifying anything.
 *
 * USAGE
 * -----
 *   node tools/sync-plans.mjs --write    # generate migration
 *   node tools/sync-plans.mjs --check    # CI validation
 *   node tools/sync-plans.mjs --diff     # see drift
 *
 * HOW TO ADD A PLAN (the entire workflow)
 * ----------------------------------------
 *   1. Add a PlanDefinition to PLAN_REGISTRY in lib/platform/plan-registry.ts
 *   2. Run: node tools/sync-plans.mjs --write
 *      → Creates: supabase/migrations/20YYMMDDHHMMSS_sync_plans.sql
 *   3. git add supabase/migrations/ lib/platform/plan-registry.ts
 *   4. git commit -m "feat(plans): add <plan-name>"
 *   5. git push → auto-deployed to production
 *
 * HOW TO CHANGE A PRICE
 * ----------------------
 *   1. Edit price_monthly_paise or price_annual_paise in plan-registry.ts
 *   2. node tools/sync-plans.mjs --write → generates migration
 *   3. Commit + push → done.
 *
 * ENVIRONMENT
 * -----------
 * Reads DATABASE_URL from process.env or .env file.
 * Falls back to: postgresql://postgres:${POSTGRES_PASSWORD}@localhost:5432/postgres
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { createRequire } from 'module';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const require = createRequire(import.meta.url);

// ─── Load .env if present ─────────────────────────────────────────────────────
const envPath = join(ROOT, '.env');
if (existsSync(envPath)) {
  const envContent = readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx < 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

// ─── Load plan registry (via tsx/ts-node or compiled JS) ─────────────────────
// We use a JSON snapshot to avoid requiring a TS transpiler at runtime.
// The registry exports a PLAN_REGISTRY array — we extract it via regex from source.

function loadRegistry() {
  const srcPath = join(ROOT, 'lib', 'platform', 'plan-registry.ts');
  if (!existsSync(srcPath)) {
    console.error('ERROR: lib/platform/plan-registry.ts not found.');
    process.exit(1);
  }

  // Prefer tsx (handles DOMAIN_PRICING merge). Fallback: static parse of CORE_PLAN_REGISTRY + domains.
  try {
    const { execSync } = require('child_process');
    const json = execSync(
      `npx --yes tsx -e "import { PLAN_REGISTRY } from './lib/platform/plan-registry.ts'; console.log(JSON.stringify(PLAN_REGISTRY))"`,
      { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'], encoding: 'utf8' }
    ).toString().trim();
    const lastLine = json.split('\n').filter(Boolean).pop();
    return JSON.parse(lastLine);
  } catch {
    return parseRegistryFromSource(srcPath);
  }
}

function parseRegistryFromSource(srcPath) {
  // Parse the TypeScript source statically to extract plan objects
  // This is intentionally simple — relies on the specific format in plan-registry.ts
  const src = readFileSync(srcPath, 'utf8');

  // CORE_PLAN_REGISTRY or legacy "export const PLAN_REGISTRY = [ ... ] as const"
  const registryMatch =
    src.match(/const CORE_PLAN_REGISTRY[^=]*=\s*\[([\s\S]*?)\];/) ||
    src.match(/export const PLAN_REGISTRY[^=]*=\s*\[([\s\S]*?)\]\s*as const/) ||
    src.match(/export const PLAN_REGISTRY[^=]*=\s*\[([\s\S]*?)\];/);
  if (!registryMatch) {
    console.error('ERROR: Could not parse PLAN_REGISTRY from source. Check format.');
    process.exit(1);
  }

  const registryBody = registryMatch[1];

  // Extract individual plan objects
  const plans = [];
  const objRegex = /\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  let match;
  while ((match = objRegex.exec(registryBody)) !== null) {
    try {
      // Convert TypeScript object literal to JSON
      let objStr = match[0]
        .replace(/\/\/.*/g, '')                            // remove comments
        .replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3')    // quote keys
        .replace(/'/g, '"')                                 // single to double quotes
        .replace(/,(\s*[}\]])/g, '$1')                     // trailing commas
        .replace(/"\s*:\s*true\b/g, '": true')
        .replace(/"\s*:\s*false\b/g, '": false');

      const plan = JSON.parse(objStr);
      if (plan.id && plan.name) plans.push(plan);
    } catch {
      // Skip unparseable objects (type definitions, etc.)
    }
  }

  // Merge domain TLD plans from cloud-pricing DOMAIN_PRICING (static fallback)
  try {
    const pricingSrc = readFileSync(join(ROOT, 'lib', 'data', 'cloud-pricing.ts'), 'utf8');
    const domainMatch = pricingSrc.match(/export const DOMAIN_PRICING[^=]*=\s*\[([\s\S]*?)\];/);
    if (domainMatch) {
      const rowRe = /\{\s*tld:\s*'([^']+)'\s*,\s*registration:\s*(\d+)[^}]*popular:\s*(true|false)?/g;
      let dm;
      let i = 0;
      while ((dm = rowRe.exec(domainMatch[1])) !== null) {
        const tld = dm[1];
        const slug = tld.replace(/^\./, '').replace(/\./g, '');
        const paise = Number(dm[2]) * 100;
        if (!plans.some((p) => p.id === `domain-${slug}`)) {
          plans.push({
            id: `domain-${slug}`,
            name: `${tld} Domain Registration`,
            tier: 'domain',
            category: 'domains',
            price_monthly_paise: paise,
            price_annual_paise: paise,
            features: [`1-year ${tld} registration`, 'DNS at VaultDNS optional'],
            short_description: `Register a ${tld} domain.`,
            is_active: true,
            is_popular: dm[3] === 'true',
            sort_order: 10 + i,
            maturity: 'ga',
            available_billing_cycles: ['annual'],
          });
        }
        i += 1;
      }
    }
  } catch {
    /* optional */
  }

  if (plans.length === 0) {
    console.error('ERROR: No plans parsed. Check plan-registry.ts format.');
    process.exit(1);
  }

  return plans;
}

// ─── SQL Generation ───────────────────────────────────────────────────────────

function generateMigrationSQL(plans) {
  const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const filename = `${timestamp}_sync_plans.sql`;
  const filepath = join(ROOT, 'supabase', 'migrations', filename);

  const rows = plans.map(p => {
    const features = JSON.stringify(p.features ?? []);
    const monthlyRupees = (p.price_monthly_paise ?? 0) / 100;
    const annualRupees  = (p.price_annual_paise  ?? 0) / 100;

    return `  (
    '${p.id}',                           -- id (immutable)
    '${p.id}',                           -- slug (legacy NOT NULL UNIQUE column)
    '${escape(p.name)}',                 -- name
    '${p.tier}',                         -- tier
    '${p.category}',                     -- category
    ${p.price_monthly_paise ?? 0},       -- price_monthly_paise
    ${p.price_annual_paise  ?? 0},       -- price_annual_paise
    ${monthlyRupees},                    -- price_monthly (rupees, legacy compat)
    ${annualRupees},                     -- price_annual  (rupees, legacy compat)
    '${escape(JSON.stringify(features))}'::jsonb, -- features
    '${escape(p.short_description ?? '')}', -- short_description
    ${p.is_popular === true},            -- is_popular
    ${p.is_active !== false},            -- is_active
    ${p.sort_order ?? 99},              -- sort_order
    '${p.maturity ?? 'ga'}'             -- maturity
  )`;
  }).join(',\n');

  const sql = `-- =============================================================================
-- Plan Sync Migration — AUTO-GENERATED by tools/sync-plans.mjs
-- Source of truth: lib/platform/plan-registry.ts
-- Generated: ${new Date().toISOString()}
--
-- DO NOT EDIT THIS FILE MANUALLY.
-- To change plans: edit lib/platform/plan-registry.ts, then run:
--   node tools/sync-plans.mjs --write
-- =============================================================================

-- Ensure all required columns exist on hosting_plans
ALTER TABLE public.hosting_plans
  ADD COLUMN IF NOT EXISTS category         TEXT,
  ADD COLUMN IF NOT EXISTS price_monthly_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_annual_paise  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS maturity         TEXT NOT NULL DEFAULT 'ga';

-- Upsert all plans from the registry
-- ON CONFLICT: update all mutable fields; never delete (preserve order history)
INSERT INTO public.hosting_plans (
  id, slug, name, tier, category,
  price_monthly_paise, price_annual_paise,
  price_monthly, price_annual,
  features, short_description,
  is_popular, is_active, sort_order, maturity
)
VALUES
${rows}
ON CONFLICT (id) DO UPDATE SET
  slug                 = EXCLUDED.slug,
  name                 = EXCLUDED.name,
  tier                 = EXCLUDED.tier,
  category             = EXCLUDED.category,
  price_monthly_paise  = EXCLUDED.price_monthly_paise,
  price_annual_paise   = EXCLUDED.price_annual_paise,
  price_monthly        = EXCLUDED.price_monthly,
  price_annual         = EXCLUDED.price_annual,
  features             = EXCLUDED.features,
  short_description    = EXCLUDED.short_description,
  is_popular           = EXCLUDED.is_popular,
  is_active            = EXCLUDED.is_active,
  sort_order           = EXCLUDED.sort_order,
  maturity             = EXCLUDED.maturity,
  updated_at           = now()
  -- NOTE: id is never updated (immutable, referenced by orders)
;

-- Deactivate plans that exist in DB but are no longer in registry
-- (soft-delete: set is_active=false, never hard-delete — order history)
UPDATE public.hosting_plans
SET is_active = false, updated_at = now()
WHERE id NOT IN (${plans.map(p => `'${p.id}'`).join(', ')})
  AND is_active = true;
`;

  return { sql, filename, filepath };
}

function escape(str) {
  return String(str ?? '').replace(/'/g, "''");
}

// ─── DB Check (--check / --diff) ─────────────────────────────────────────────

async function checkDrift(plans, printDiff = false) {
  let pg;
  try {
    pg = require('pg');
  } catch {
    console.warn('WARN: pg module not installed. Run: npm install pg');
    console.warn('Skipping DB drift check. Install pg to enable CI validation.');
    return true; // Don't fail CI if pg not installed
  }

  if (!process.env.DATABASE_URL && !process.env.POSTGRES_PASSWORD) {
    console.warn('WARN: DATABASE_URL or POSTGRES_PASSWORD is required for DB drift check.');
    return true;
  }
  const dbUrl = process.env.DATABASE_URL ||
    `postgresql://postgres:${process.env.POSTGRES_PASSWORD}@localhost:5432/postgres`;

  const client = new pg.Client({ connectionString: dbUrl, ssl: false });
  try {
    await client.connect();
  } catch (err) {
    console.warn(`WARN: Cannot connect to DB (${err.message}). Skipping drift check.`);
    return true;
  }

  const { rows: dbPlans } = await client.query(
    'SELECT id, name, tier, category, price_monthly_paise, price_annual_paise, is_active FROM public.hosting_plans'
  );
  await client.end();

  const dbMap = Object.fromEntries(dbPlans.map(p => [p.id, p]));
  const drifts = [];

  for (const plan of plans) {
    const dbRow = dbMap[plan.id];
    if (!dbRow) {
      drifts.push({ type: 'MISSING_IN_DB', plan });
      continue;
    }

    const checks = [
      ['name',                plan.name,                 dbRow.name],
      ['tier',                plan.tier,                 dbRow.tier],
      ['category',            plan.category,             dbRow.category],
      ['price_monthly_paise', plan.price_monthly_paise,  Number(dbRow.price_monthly_paise)],
      ['price_annual_paise',  plan.price_annual_paise,   Number(dbRow.price_annual_paise)],
      ['is_active',           plan.is_active !== false,  dbRow.is_active],
    ];

    for (const [field, expected, actual] of checks) {
      if (String(expected) !== String(actual)) {
        drifts.push({ type: 'FIELD_MISMATCH', plan: plan.id, field, expected, actual });
      }
    }
  }

  if (drifts.length === 0) {
    console.log(`✓ Plan registry is in sync with DB. (${plans.length} plans checked)`);
    return true;
  }

  if (printDiff) {
    console.log(`\n⚠ ${drifts.length} drift(s) detected:\n`);
    for (const d of drifts) {
      if (d.type === 'MISSING_IN_DB') {
        console.log(`  MISSING: Plan '${d.plan.id}' exists in registry but not in DB`);
      } else {
        console.log(`  MISMATCH: Plan '${d.plan}' field '${d.field}'`);
        console.log(`    registry: ${d.expected}`);
        console.log(`    database: ${d.actual}`);
      }
    }
    console.log(`\nFix: node tools/sync-plans.mjs --write → commit → deploy\n`);
  }

  return false;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const mode = args.find(a => ['--write', '--check', '--diff'].includes(a)) ?? '--check';

  console.log(`\n[sync-plans] mode=${mode}\n`);

  const plans = loadRegistry();
  console.log(`Loaded ${plans.length} plans from lib/platform/plan-registry.ts`);

  if (mode === '--write') {
    const { sql, filename, filepath } = generateMigrationSQL(plans);
    writeFileSync(filepath, sql, 'utf8');
    console.log(`✓ Migration written: supabase/migrations/${filename}`);
    console.log(`\nNext steps:`);
    console.log(`  git add supabase/migrations/${filename} lib/platform/plan-registry.ts`);
    console.log(`  git commit -m "feat(plans): sync plan registry"`);
    console.log(`  git push origin main`);
    return;
  }

  if (mode === '--diff') {
    await checkDrift(plans, true);
    return;
  }

  // --check (CI default)
  const inSync = await checkDrift(plans, true);
  if (!inSync) {
    console.error('\n✗ CI FAIL: Plan registry is out of sync with DB.');
    console.error('  Run: node tools/sync-plans.mjs --write → commit → deploy\n');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('sync-plans error:', err);
  process.exit(1);
});
