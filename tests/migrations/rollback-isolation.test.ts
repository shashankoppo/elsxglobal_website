/**
 * R1 — migrate.mjs must never discover rollback scripts.
 * Poison canary under ops/rollbacks/ must not execute or be recorded.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import pg from 'pg';
import { spawnSync } from 'child_process';

const ROOT = path.resolve(__dirname, '../..');
const ROLLBACK_DIR = path.join(ROOT, 'ops', 'rollbacks');
const CANARY = path.join(ROLLBACK_DIR, '99999999999999_poison_canary.rollback.sql');
const MARKER_TABLE = 'wave0_poison_canary_marker';

const dbGuardOn = process.env.TEST_DB_GUARD === '1';

describe.skipIf(!dbGuardOn)('migrate.mjs rollback isolation (poison canary)', () => {
  let client: pg.Client;
  let databaseUrl: string;

  beforeAll(async () => {
    databaseUrl = assertTestDbGuard();
    fs.mkdirSync(ROLLBACK_DIR, { recursive: true });
    fs.writeFileSync(
      CANARY,
      `-- POISON CANARY — must never be applied by migrate.mjs
CREATE TABLE IF NOT EXISTS public.${MARKER_TABLE} (id int PRIMARY KEY);
INSERT INTO public.${MARKER_TABLE} (id) VALUES (1) ON CONFLICT DO NOTHING;
`,
      'utf8'
    );
    client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    await client.query(`DROP TABLE IF EXISTS public.${MARKER_TABLE}`);
  }, 60_000);

  afterAll(async () => {
    try {
      if (fs.existsSync(CANARY)) fs.unlinkSync(CANARY);
    } catch {
      /* ignore */
    }
    if (client) {
      await client.query(`DROP TABLE IF EXISTS public.${MARKER_TABLE}`).catch(() => undefined);
      await client.end();
    }
  });

  it('running migrate.mjs does not execute or record the poison canary', async () => {
    const res = spawnSync('node', ['scripts/migrate.mjs'], {
      cwd: ROOT,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        MIGRATIONS_STRICT: 'true',
      },
      encoding: 'utf8',
    });
    expect(res.status).toBe(0);

    const marker = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`,
      [MARKER_TABLE]
    );
    expect(marker.rowCount).toBe(0);

    const recorded = await client.query(
      `SELECT 1 FROM public._supabase_migrations WHERE name LIKE '%poison_canary%' OR version LIKE '99999999999999%'`
    );
    expect(recorded.rowCount).toBe(0);
  }, 120_000);
});
