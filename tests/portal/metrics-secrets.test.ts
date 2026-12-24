import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  ENGINE_ORDER_CONTEXT_SELECT,
  ENGINE_METRICS_CONTEXT_SELECT,
  ENGINE_SERVICE_CONTEXT_JOIN,
  ENGINE_SERVICE_CONTEXT_SELECT,
  METRICS_NODE_SELECT,
  METRICS_SERVICE_SELECT,
  metricsPayloadLeaksSecret,
} from '@/lib/provisioning/metricsSelect';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();
const requireAuth = vi.fn();
const getLiveServiceMetrics = vi.fn();

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.maybeSingle = vi.fn(async () =>
    Array.isArray(result.data) ? { data: result.data[0] ?? null, error: result.error } : result,
  );
  q.single = vi.fn(async () =>
    Array.isArray(result.data) ? { data: result.data[0] ?? null, error: result.error } : result,
  );
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

const FULL_PASSWORD = 'MetricsSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!NODEKEYNEVERLOAD99';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const SERVICE_ID = '33333333-3333-4333-8333-333333333333';

const leakyService = {
  id: SERVICE_ID,
  user_id: OWNER_ID,
  status: 'active',
  provisioning_mode: 'manual',
  adapter: 'manual',
  password: FULL_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
};

const leakyNode = {
  id: 'node-1',
  hostname: 'pve.internal',
  provider_type: 'proxmox',
  api_key: NODE_API_KEY,
};

let tableResults: Record<string, QueryResult> = {};
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => {
    const q = queryChain(tableResults[table] || { data: null, error: null });
    const originalSelect = q.select as (...args: unknown[]) => unknown;
    const originalEq = q.eq as (...args: unknown[]) => unknown;
    q.select = vi.fn((cols: string) => {
      selectCalls.push({ table, cols: String(cols) });
      return originalSelect(cols);
    });
    q.eq = vi.fn((col: string, val: unknown) => {
      eqCalls.push({ table, col, val });
      return originalEq(col, val);
    });
    return q;
  }),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('metrics routes must not open a service-role client');
  },
}));

vi.mock('@/lib/supabase/auth-helpers', () => ({
  requireAuth: () => requireAuth(),
}));

vi.mock('@/lib/provisioning/ProvisioningEngine', () => ({
  ProvisioningEngine: {
    getLiveServiceMetrics: (...args: unknown[]) => getLiveServiceMetrics(...args),
  },
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

function expectNoSecrets(payload: unknown) {
  const text = JSON.stringify(payload);
  expect(text).not.toMatch(/MetricsSecretPass-NEVER-ECHO|NODEKEYNEVERLOAD99/);
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:/);
  expect(metricsPayloadLeaksSecret(payload)).toBe(false);
}

describe('metrics select allowlists', () => {
  it('keeps password and node api_key out of metrics and engine context selects', () => {
    expect(METRICS_SERVICE_SELECT).toBe('id, user_id, status, provisioning_mode, adapter');
    expect(METRICS_SERVICE_SELECT).not.toMatch(/password|api_key|\*/);
    expect(METRICS_NODE_SELECT).not.toMatch(/api_key|password|token|secret|\*/);
    expect(ENGINE_SERVICE_CONTEXT_SELECT).not.toMatch(/password|manual_setup_notes|api_key|\*/);
    expect(ENGINE_ORDER_CONTEXT_SELECT).not.toMatch(/password|api_key|\*/);
    expect(ENGINE_SERVICE_CONTEXT_JOIN).not.toMatch(/password|api_key|\*/);
    expect(ENGINE_METRICS_CONTEXT_SELECT).not.toMatch(/password|api_key|\*/);
  });

  it('stops metrics routes and engine context from selecting full rows or node keys', () => {
    const files = [
      'app/api/services/metrics/route.ts',
      'app/api/portal/metrics/route.ts',
      'lib/provisioning/ProvisioningEngine.ts',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(src, rel).not.toMatch(/from\('hosting_services'\)[\s\S]{0,120}select\('\*'\)/);
      expect(src, rel).not.toMatch(/infrastructure_nodes\(\*\)/);
      expect(src, rel).not.toMatch(/select\('\*, hosting_orders\(\*\)'\)/);
    }
    const servicesMetrics = fs.readFileSync(
      path.join(ROOT, 'app/api/services/metrics/route.ts'),
      'utf8',
    );
    expect(servicesMetrics).toMatch(/METRICS_SERVICE_SELECT/);
    expect(servicesMetrics).not.toMatch(/infrastructure_nodes/);
    expect(servicesMetrics).not.toMatch(/createServiceClient\s*\(/);
    const engine = fs.readFileSync(path.join(ROOT, 'lib/provisioning/ProvisioningEngine.ts'), 'utf8');
    expect(engine).toMatch(/ENGINE_SERVICE_CONTEXT_JOIN/);
    expect(engine).toMatch(/ENGINE_METRICS_CONTEXT_SELECT/);
    expect(engine).toMatch(/getMetricsServiceContext/);
  });
});

describe('GET /api/services/metrics', () => {
  beforeEach(() => {
    getUser.mockReset();
    getLiveServiceMetrics.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    tableResults = {
      hosting_services: { data: leakyService, error: null },
      service_allocations: {
        data: { service_id: SERVICE_ID, infrastructure_nodes: leakyNode },
        error: null,
      },
    };
    getLiveServiceMetrics.mockResolvedValue({
      available: false,
      source: 'none',
      reason: 'Live telemetry is unavailable. The hypervisor did not report metrics for this server.',
      status: 'active',
    });
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/services/metrics/route');
    const res = await GET(new Request(`http://localhost/api/services/metrics?id=${SERVICE_ID}`));
    expect(res.status).toBe(401);
    expect(getLiveServiceMetrics).not.toHaveBeenCalled();
  });

  it('does not load password or node api_key and omits them from JSON', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/services/metrics/route');
    const res = await GET(new Request(`http://localhost/api/services/metrics?id=${SERVICE_ID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.available).toBe(false);
    expect(body.cpu).toBeNull();
    expect(body.ram).toBeNull();
    expect(body.disk).toBeNull();
    expectNoSecrets(body);
    expect(selectCalls.some((call) => call.table === 'hosting_services')).toBe(true);
    for (const call of selectCalls) {
      expect(call.cols).not.toMatch(/\*|password|api_key/);
    }
    expect(sessionClient.from).not.toHaveBeenCalledWith('service_allocations');
    expect(sessionClient.from).not.toHaveBeenCalledWith('infrastructure_nodes');
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
  });

  it('returns 404 when another user asks for this service', async () => {
    getUser.mockResolvedValue({
      data: { user: { ...ownerUser, id: OTHER_ID } },
      error: null,
    });
    tableResults.hosting_services = { data: null, error: null };
    const { GET } = await import('@/app/api/services/metrics/route');
    const res = await GET(new Request(`http://localhost/api/services/metrics?id=${SERVICE_ID}`));
    expect(res.status).toBe(404);
    const body = await res.json();
    expectNoSecrets(body);
    expect(getLiveServiceMetrics).not.toHaveBeenCalled();
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OTHER_ID),
    ).toBe(true);
  });
});

describe('GET /api/portal/metrics', () => {
  beforeEach(() => {
    requireAuth.mockReset();
    getLiveServiceMetrics.mockReset();
    getLiveServiceMetrics.mockResolvedValue({
      available: false,
      source: 'none',
      reason: 'Live telemetry is unavailable. The hypervisor did not report metrics for this server.',
      status: 'active',
    });
  });

  it('returns 401 when the caller is not signed in', async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    });
    const { GET } = await import('@/app/api/portal/metrics/route');
    const res = await GET(new Request(`http://localhost/api/portal/metrics?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(401);
    expect(getLiveServiceMetrics).not.toHaveBeenCalled();
  });

  it('omits passwords from portal metrics JSON even if a full row is returned', async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      userId: OWNER_ID,
      user: ownerUser,
      supabase: {
        from: vi.fn(() => queryChain({ data: leakyService, error: null })),
      },
    });
    const { GET } = await import('@/app/api/portal/metrics/route');
    const res = await GET(new Request(`http://localhost/api/portal/metrics?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = body.data || body;
    expect(payload.available).toBe(false);
    expect(payload.cpu).toBeNull();
    expectNoSecrets(body);
  });

  it('returns 404 when another user asks for this service', async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      userId: OTHER_ID,
      user: { ...ownerUser, id: OTHER_ID },
      supabase: {
        from: vi.fn(() => queryChain({ data: leakyService, error: null })),
      },
    });
    const { GET } = await import('@/app/api/portal/metrics/route');
    const res = await GET(new Request(`http://localhost/api/portal/metrics?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(404);
    const body = await res.json();
    expectNoSecrets(body);
    expect(getLiveServiceMetrics).not.toHaveBeenCalled();
  });
});
