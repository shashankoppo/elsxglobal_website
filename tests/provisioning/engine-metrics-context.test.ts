import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENGINE_METRICS_CONTEXT_SELECT,
  ENGINE_SERVICE_CONTEXT_JOIN,
} from '@/lib/provisioning/metricsSelect';

const selectCalls: Array<{ table: string; cols: string }> = [];

function queryChain(table: string, result: { data: unknown; error: unknown }) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn((cols: string) => {
    selectCalls.push({ table, cols: String(cols) });
    return q;
  });
  q.eq = vi.fn(self);
  q.single = vi.fn(async () => result);
  q.maybeSingle = vi.fn(async () => result);
  return q;
}

const SERVICE_ID = '33333333-3333-4333-8333-333333333333';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      if (table === 'hosting_services') {
        return queryChain(table, {
          data: {
            id: SERVICE_ID,
            user_id: '22222222-2222-4222-8222-222222222222',
            status: 'active',
            provisioning_mode: 'manual',
            adapter: 'manual',
            external_id: 'ext-1',
            tier: 'vps',
            hosting_orders: { id: 'ord-1', plan_tier: 'vps', notes: null },
          },
          error: null,
        });
      }
      return queryChain(table, { data: { id: 1 }, error: null });
    },
  }),
}));

describe('ProvisioningEngine metrics context queries', () => {
  beforeEach(() => {
    selectCalls.length = 0;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  });

  it('loads metrics context without password or api_key columns', async () => {
    const { ProvisioningEngine } = await import('@/lib/provisioning/ProvisioningEngine');
    const ctx = await ProvisioningEngine.getMetricsServiceContext(SERVICE_ID);
    expect(ctx.service).not.toHaveProperty('password');
    expect(JSON.stringify(ctx.service)).not.toMatch(/password|api_key/);
    const serviceSelects = selectCalls.filter((call) => call.table === 'hosting_services');
    expect(serviceSelects.length).toBeGreaterThan(0);
    for (const call of serviceSelects) {
      expect(call.cols).not.toMatch(/\*|password|api_key/);
      expect(call.cols).toContain('provisioning_mode');
    }
    expect(serviceSelects[0].cols).toBe(ENGINE_METRICS_CONTEXT_SELECT);
  });

  it('loads engine context without hosting password columns', async () => {
    const { ProvisioningEngine } = await import('@/lib/provisioning/ProvisioningEngine');
    const ctx = await ProvisioningEngine.getServiceContext(SERVICE_ID);
    expect(ctx.service).not.toHaveProperty('password');
    const serviceSelects = selectCalls.filter((call) => call.table === 'hosting_services');
    expect(serviceSelects[0].cols).toBe(ENGINE_SERVICE_CONTEXT_JOIN);
    for (const call of serviceSelects) {
      expect(call.cols).not.toMatch(/\*|password|api_key/);
    }
  });
});
