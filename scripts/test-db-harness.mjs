#!/usr/bin/env node
/**
 * Wave 0.1 — Supabase-compatible DB test harness (A1).
 *
 * Brings up compose `db` + `auth` (digest-pinned via docker-compose.harness.yml),
 * waits for health, runs scripts/migrate.mjs with MIGRATIONS_STRICT=true,
 * verifies auth.users / roles / claim_order_for_fulfillment, then either:
 *   --up     leave stack running and print env for tests
 *   --run    run vitest invariants with TEST_DB_GUARD=1 (default)
 *   --down   tear down harness volumes
 *
 * Never connects to production. Refuses if DATABASE_URL host is not local/compose.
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

const COMPOSE = [
  'docker',
  'compose',
  '-f',
  'docker-compose.yml',
  '-f',
  'docker-compose.harness.yml',
  '-p',
  'elsxglobal-harness',
];

function run(cmd, args, opts = {}) {
  // Never use shell:true for docker — on Windows it drops the `compose` subcommand
  // and treats `-f` as a docker global flag.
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

    console.log('[harness] schema OK: auth.users, roles (service_role/anon/authenticated), claim_order_for_fulfillment');
  } finally {
    await client.end();
  }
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
    // PostgREST published on host :54321 by docker-compose.harness.yml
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

async function up() {
  process.env.TEST_DB_GUARD = '1';
  assertGuard(DATABASE_URL);

  console.log('[harness] starting db + auth + rest (digest-pinned)...');
  run(COMPOSE[0], [...COMPOSE.slice(1), 'up', '-d', '--build', 'db', 'auth', 'rest'], {
    env: {
      POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
      JWT_SECRET: HARNESS_JWT,
    },
  });

  console.log('[harness] waiting for Postgres on', DATABASE_URL.replace(HARNESS_PG_PASSWORD, '***'));
  await waitForPg(DATABASE_URL);

  // Give GoTrue a moment to create auth schema
  await new Promise((r) => setTimeout(r, 8000));

  // GoTrue owns auth.*; the 000000…stubs migration ALTERs reserved roles / auth.users
  // and fails under modern supabase/postgres even as postgres. When auth.users exists,
  // record that stub as applied so migrate.mjs continues with business migrations.
  {
    const pg = await import('pg');
    const client = new pg.default.Client({ connectionString: DATABASE_URL });
    await client.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public._supabase_migrations (
          version VARCHAR(255) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      const authUsers = await client.query(`
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'auth' AND table_name = 'users'
      `);
      if (authUsers.rowCount) {
        await client.query(`
          INSERT INTO public._supabase_migrations (version, name)
          VALUES ('00000000000000', '00000000000000_supabase_auth_stubs.sql')
          ON CONFLICT (version) DO NOTHING
        `);
        console.log('[harness] auth.users present — marked auth stubs migration applied');
      } else {
        console.warn('[harness] auth.users missing — GoTrue may still be booting');
      }
    } finally {
      await client.end();
    }
  }

  console.log('[harness] running migrations (MIGRATIONS_STRICT=true)...');
  run('node', ['scripts/migrate.mjs'], {
    env: {
      DATABASE_URL,
      MIGRATIONS_STRICT: 'true',
      SKIP_MIGRATIONS: 'false',
      POSTGRES_PASSWORD: HARNESS_PG_PASSWORD,
      JWT_SECRET: HARNESS_JWT,
    },
  });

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

  if (mode === '--up' || mode === '--run') {
    const envBlock = await up();
    if (mode === '--up') {
      console.log('[harness] stack is up. Run: npm run test:invariants');
      return;
    }

    console.log('[harness] running invariant tests...');
    const res = spawnSync(
      'npx',
      ['vitest', 'run', 'tests/invariants', 'tests/helpers/testDbGuard.test.ts'],
      {
        cwd: ROOT,
        stdio: 'inherit',
        shell: true,
        env: { ...process.env, ...envBlock },
      }
    );
    process.exit(res.status ?? 1);
  }

  console.error('Usage: node scripts/test-db-harness.mjs [--run|--up|--down]');
  process.exit(2);
}

main().catch((err) => {
  console.error('[harness] FATAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
