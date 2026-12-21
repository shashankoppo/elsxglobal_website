import { describe, expect, it, vi } from 'vitest';
import { TENANT_GUC, TENANT_GUC_SQL, withTenantLocal } from '@/lib/tenancy/pgSession';
import type { PoolClient } from 'pg';

describe('pgSession SET LOCAL', () => {
  it('exposes GUC name used by RLS proof migration', () => {
    expect(TENANT_GUC).toBe('app.current_tenant_id');
    expect(TENANT_GUC_SQL).toContain(TENANT_GUC);
  });

  it('BEGIN → set_config → COMMIT on success', async () => {
    const queries: string[] = [];
    const client = {
      query: vi.fn(async (sql: string) => {
        queries.push(typeof sql === 'string' ? sql : String(sql));
        return { rows: [] };
      }),
    } as unknown as PoolClient;

    const out = await withTenantLocal(
      client,
      {
        userId: 'u1',
        tenantId: 't1',
        role: null,
        establishedAt: new Date().toISOString(),
        tenantSource: 'app_metadata',
      },
      async () => 42
    );

    expect(out).toBe(42);
    expect(queries[0]).toBe('BEGIN');
    expect(queries.some((q) => q.includes('set_config') || q === 'SELECT set_config($1, $2, true)')).toBe(
      true
    );
    expect(queries[queries.length - 1]).toBe('COMMIT');
  });
});
