#!/usr/bin/env node
/**
 * Wave 0.1 — Supabase-compatible DB test harness (A1).
 *
 * Brings up compose `db` + `auth` (+ `rest`) digest-pinned via docker-compose.harness.yml,
 * waits for health, runs scripts/migrate.mjs with MIGRATIONS_STRICT=true,
 * verifies auth.users / roles / claim_order_for_fulfillment, then either:
 *   --up     leave stack running and print env for tests
 *   --run    run vitest invariants with TEST_DB_GUARD=1 (default)
 *   --down   tear down harness volumes
 *   --migrate-only  up + strict migrate + verify (no vitest); used by CI skip-guard path
 *
 * Never connects to production. Refuses if DATABASE_URL host is not local/compose.
 *
 * HONESTY: does NOT pre-record any migration as applied. Auth stubs run for real.
 * Pre-step mirrors production: wait until GoTrue has created auth.users (compose auth
 * healthy), then migrate — same ordering as Coolify (db → auth → app migrate).
 */

import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const HARNESS_PG_PASSWORD = 'harness_test_pg_password_w01';
const HARNESS_JWT = 'harness-test-jwt-secret-wave0-must-be-32chars-min';
const HARNESS_PORT = process.env.HARNESS_DB_PORT || '54322';
const DATABASE_URL = `postgresql://postgres:${HARNESS_PG_PASSWORD}@127.0.0.1:${HARNESS_PORT}/postgres`;

/** Isolated compose project — never reuse fixed container_name (crash collisions). */
const COMPOSE_PROJECT = process.env.HARNESS_COMPOSE_PROJECT || 'vaulthost-harness';
const COMPOSE = [
  'docker',
  'compose',
  '-f',
  'docker-compose.yml',
  '-f',
  'docker-compose.harness.yml',
  '-p',
  COMPOSE_PROJECT,
];

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, ...(opts.env || {}) },
  });
  if (res.status !== 0 && !opts.allowFail) {
    process.exit(res.status ?? 1);
  }
  return res;
}

function makeJwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function assertGuard(url) {
  if (process.env.TEST_DB_GUARD !== '1') {
    console.error('[harness] TEST_DB_GUARD=1 required');
    process.exit(1);
  }
  const host = new URL(url.replace(/^postgresql:/, 'http:')).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`[harness] refusing non-local host: ${host}`);
    process.exit(1);
  }
}

async function waitForPg(url, attempts = 60) {
  const pg = await import('pg');
  for (let i = 0; i < attempts; i++) {
    const client = new pg.default.Client({ connectionString: url });
    try {
      await client.connect();
      await client.query('SELECT 1');
      await client.end();
      return;
    } catch {
      try {
        await client.end();
      } catch {
        /* ignore */
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Postgres did not become ready in time');
}

/**
 * Production mirror: Coolify waits for auth healthy before app migrate.
 * GoTrue creates auth.users; we wait for that table before migrate.mjs.
 */
async function waitForAuthUsers(url, attempts = 90) {
  const pg = await import('pg');
  for (let i = 0; i < attempts; i++) {
    const client = new pg.default.Client({ connectionString: url });
    try {
      await client.connect();
      const res = await client.query(`
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'auth' AND table_name = 'users'
      `);
      await client.end();
      if (res.rowCount) {
        console.log('[harness] auth.users present (GoTrue ready) — mirroring production boot order');
        return;
      }
    } catch {
      try {
        await client.end();
      } catch {
        /* ignore */
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('auth.users not created by GoTrue in time — cannot mirror production migrate gate');
}

async function verifySchema(url) {
  const pg = await import('pg');
  const client = new pg.default.Client({ connectionString: url });
  await client.connect();
  try {
    const users = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema='auth' AND table_name='users'`
    );
    if (!users.rowCount) throw new Error('auth.users missing — is GoTrue up?');

    for (const role of ['service_role', 'anon', 'authenticated']) {
      const r = await client.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role]);
      if (!r.rowCount) throw new Error(`role ${role} missing`);
    }

    const rpc = await client.query(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'claim_order_for_fulfillment'`
    );
    if (!rpc.rowCount) throw new Error('claim_order_for_fulfillment RPC missing after migrate');

    // Poison canary: ops/rollbacks must never be discovered or recorded as applied.
    const poison = await client.query(`
      SELECT version, name FROM public._supabase_migrations
      WHERE name ILIKE '%rollback%' OR name ILIKE '%poison%' OR version LIKE 'poison%'
    `);
    if (poison.rowCount) {
      throw new Error(`poison/rollback migration recorded: ${JSON.stringify(poison.rows)}`);
    }

    const applied = await client.query(
      `SELECT COUNT(*)::int AS n FROM public._supabase_migrations`
    );
    console.log(
      `[harness] schema OK: auth.users, roles, claim RPC; migrations recorded=${applied.rows[0].n}; poison canary absent`
    );
  } finally {
    await client.end();
  }
}

async function reloadPostgrest(url) {
  const pg = await import('pg');
  const client = new pg.default.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`NOTIFY pgrst, 'reload schema'`);
    console.log('[harness] NOTIFY pgrst reload schema (email_log / fulfillOrder PostgREST path)');
  } finally {
    await client.end();
  }
  // Brief settle for PostgREST schema cache
  await new Promise((r) => setTimeout(r, 2000));
}

function printEnv() {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 10 * 365 * 24 * 60 * 60;
  const anon = makeJwt({ role: 'anon', iss: 'supabase', iat: now, exp }, HARNESS_JWT);
  const service = makeJwt({ role: 'service_role', iss: 'supabase', iat: now, exp }, HARNESS_JWT);

  const envBlock = {
    TEST_DB_GUARD: '1',
    DATABASE_URL: DATABASE_URL,
    SUPABASE_DB_URL: DATABASE_URL,
    POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
    JWT_SECRET: HARNESS_JWT,
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service,
    FULFILLMENT_MODE: 'manual',
  };

  const outPath = path.join(ROOT, '.harness.env');
  const lines = Object.entries(envBlock).map(([k, v]) => `${k}=${v}`);
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  console.log(`[harness] wrote ${outPath}`);
  for (const [k] of Object.entries(envBlock)) {
    console.log(`[harness] export ${k}=<set>`);
  }
  return envBlock;
}

function assertNoPoisonDiscovery() {
  const rollbacksDir = path.join(ROOT, 'ops', 'rollbacks');
  if (!fs.existsSync(rollbacksDir)) {
    console.log('[harness] ops/rollbacks/ absent — poison canary N/A');
    return;
  }
  // migrate.mjs only scans supabase/migrations — prove rollbacks are outside that path
  const migrationsDir = path.join(ROOT, 'supabase', 'migrations');
  const migFiles = fs.readdirSync(migrationsDir);
  const leaked = migFiles.filter((f) => /rollback|poison/i.test(f));
  if (leaked.length) {
    console.error('[harness] poison/rollback files inside supabase/migrations:', leaked);
    process.exit(1);
  }
  console.log('[harness] ops/rollbacks/ exists but is outside migrate scan path — OK');
}

async function up() {
  process.env.TEST_DB_GUARD = '1';
  assertGuard(DATABASE_URL);
  assertNoPoisonDiscovery();

  console.log('[harness] starting db + auth + rest + api-gw (digest-pinned; /rest/v1/ rewrite)...');
  run(COMPOSE[0], [...COMPOSE.slice(1), 'up', '-d', '--build', 'db', 'auth', 'rest', 'api-gw'], {
    env: {
      POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
      JWT_SECRET: HARNESS_JWT,
    },
  });

  console.log('[harness] waiting for Postgres on', DATABASE_URL.replace(HARNESS_PG_PASSWORD, '***'));
  await waitForPg(DATABASE_URL);
  await waitForAuthUsers(DATABASE_URL);

  console.log('[harness] running migrations (MIGRATIONS_STRICT=true) — no pre-recorded versions...');
  run('node', ['scripts/migrate.mjs'], {
    env: {
      DATABASE_URL,
      MIGRATIONS_STRICT: 'true',
      SKIP_MIGRATIONS: 'false',
      POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
      JWT_SECRET: HARNESS_JWT,
    },
  });

  console.log('[harness] re-running migrations (must be no-op)...');
  run('node', ['scripts/migrate.mjs'], {
    env: {
      DATABASE_URL,
      MIGRATIONS_STRICT: 'true',
      SKIP_MIGRATIONS: 'false',
      POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
      JWT_SECRET: HARNESS_JWT,
    },
  });

  await reloadPostgrest(DATABASE_URL);
  await verifySchema(DATABASE_URL);
  return printEnv();
}

function down() {
  run(COMPOSE[0], [...COMPOSE.slice(1), 'down', '-v'], { allowFail: true });
  console.log('[harness] down');
}

async function main() {
  const mode = process.argv[2] || '--run';

  if (mode === '--down') {
    down();
    return;
  }

  if (mode === '--up' || mode === '--run' || mode === '--migrate-only') {
    // Deterministic re-entry: tear down any prior crashed project first.
    console.log(`[harness] ensuring clean project ${COMPOSE_PROJECT}…`);
    run(COMPOSE[0], [...COMPOSE.slice(1), 'down', '--remove-orphans', '-v'], { allowFail: true });

    const envBlock = await up();
    if (mode === '--up' || mode === '--migrate-only') {
      console.log('[harness] stack is up (migrate-only/up).');
      return;
    }

    console.log('[harness] running invariant tests...');
    // Invoke vitest via node (no npx/shell) so Windows paths with spaces work.
    const jsonOutRel = '.harness-vitest-report.json';
    const jsonOut = path.join(ROOT, jsonOutRel);
    const vitestEntry = path.join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
    const res = spawnSync(
      process.execPath,
      [
        vitestEntry,
        'run',
        'tests/invariants',
        'tests/helpers/testDbGuard.test.ts',
        'tests/billing/strict-order-claim-db.test.ts',
        'tests/migrations/rollback-isolation.test.ts',
        '--reporter=default',
        '--reporter=json',
        '--outputFile',
        jsonOutRel,
      ],
      {
        cwd: ROOT,
        stdio: 'inherit',
        shell: false,
        env: { ...process.env, ...envBlock },
      }
    );
    console.log(`[harness] vitest exit=${res.status} signal=${res.signal || ''} error=${res.error || ''}`);

    // Skip-guard: DB-guarded suites must not be empty or skipped
    try {
      const report = JSON.parse(fs.readFileSync(jsonOut, 'utf8'));
      const files = report?.testResults || report?.tests || [];
      // vitest JSON structure varies; also parse numPassed/numFailed/numSkipped
      const skipped = Number(report?.numSkippedTests ?? report?.skipped ?? 0);
      const passed = Number(report?.numPassedTests ?? report?.passed ?? 0);
      const failed = Number(report?.numFailedTests ?? report?.failed ?? 0);
      const total = Number(report?.numTotalTests ?? passed + failed + skipped);
      console.log(`[harness] vitest JSON counts: passed=${passed} failed=${failed} skipped=${skipped} total=${total}`);
      if (total === 0 || passed + failed === 0) {
        console.error('[harness] SKIP-GUARD FAIL: 0 tests executed under TEST_DB_GUARD=1');
        process.exit(1);
      }
      if (skipped > 0) {
        console.error('[harness] SKIP-GUARD FAIL: skipped tests not allowed in DB-guarded suite');
        process.exit(1);
      }
      if (failed > 0) {
        console.error('[harness] SKIP-GUARD FAIL: failed tests in DB-guarded suite');
        process.exit(1);
      }
    } catch (e) {
      console.warn('[harness] could not parse vitest JSON report:', e instanceof Error ? e.message : e);
      if (res.status === 0) {
        console.error('[harness] SKIP-GUARD FAIL: missing vitest JSON report');
        process.exit(1);
      }
    }

    process.exit(res.status ?? 1);
  }

  console.error('Usage: node scripts/test-db-harness.mjs [--run|--up|--down|--migrate-only]');
  process.exit(2);
}

main().catch((err) => {
  console.error('[harness] FATAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
