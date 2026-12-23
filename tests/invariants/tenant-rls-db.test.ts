/**
 * Live Postgres RLS proof against tenant_isolation_proof.
 * Requires TEST_DB_GUARD=1 harness. Uses SET ROLE authenticated + tenant GUC.
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import { withTenantLocal } from '@/lib/tenancy/pgSession';
import type { PoolClient } from 'pg';

let client: pg.Client;
const TENANT_A = crypto.randomUUID();
const TENANT_B = crypto.randomUUID();

describe('tenant RLS on live Postgres', () => {
  beforeAll(async () => {
    const url = assertTestDbGuard();
    client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(
      `INSERT INTO public.tenant_isolation_proof (tenant_id, label) VALUES ($1, 'a'), ($2, 'b')`,
      [TENANT_A, TENANT_B]
    );
  });

  afterAll(async () => {
    await client.query(`DELETE FROM public.tenant_isolation_proof WHERE tenant_id IN ($1, $2)`, [
      TENANT_A,
      TENANT_B,
    ]);
    await client.end();
  });

  it('returns only the bound tenant rows under authenticated role', async () => {
    await client.query('SET ROLE authenticated');
    try {
      const visible = await withTenantLocal(
        client as unknown as PoolClient,
        {
          userId: TENANT_A,
          tenantId: TENANT_A,
          role: null,
          establishedAt: new Date().toISOString(),
          tenantSource: 'app_metadata',
        },
        async (c) => {
          const res = await c.query(
            `SELECT tenant_id, label FROM public.tenant_isolation_proof WHERE tenant_id IN ($1, $2)`,
            [TENANT_A, TENANT_B]
          );
          return res.rows as Array<{ tenant_id: string; label: string }>;
        }
      );
      expect(visible.map((r) => r.tenant_id)).toEqual([TENANT_A]);
    } finally {
      await client.query('RESET ROLE');
    }
  });
});
