import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  CUSTOMER_SERVER_ACTION_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT,
} from '@/lib/portal/customerServices';

const ROOT = path.resolve(__dirname, '../..');

const requireAuth = vi.fn();
const getLiveServiceMetrics = vi.fn();
const resetPassword = vi.fn();
const getServiceContext = vi.fn();

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.insert = vi.fn(self);
  q.update = vi.fn(self);
  q.delete = vi.fn(self);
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

const STORED_PASSWORD = 'ServerActionSecretPass-NEVER-LIST';
const NEW_PASSWORD = 'ServerActionResetPass-ONCE';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const SERVICE_ID = '33333333-3333-4333-8333-333333333333';

const deliveredRow = {
  id: SERVICE_ID,
  user_id: OWNER_ID,
  plan_name: 'VPS Standard',
  hostname: 'vps-owner.example',
  domain: 'vps-owner.example',
  status: 'active',
  setup_status: 'ready',
  provisioning_mode: 'auto',
  adapter: 'proxmox',
  password: STORED_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${STORED_PASSWORD}`,
  ip_address: '203.0.113.10',
  ssh_port: 22,
  specs_json: {},
};

let tableResults: Record<string, QueryResult> = {};
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];

const sessionClient = {
  auth: { getUser: vi.fn() },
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

vi.mock('@/lib/supabase/auth-helpers', () => ({
  requireAuth: () => requireAuth(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('server-action must not open a service-role client');
  },
}));

vi.mock('@/lib/provisioning/ProvisioningEngine', () => ({
  ProvisioningEngine: {
    getLiveServiceMetrics: (...args: unknown[]) => getLiveServiceMetrics(...args),
    resetPassword: (...args: unknown[]) => resetPassword(...args),
    getServiceContext: (...args: unknown[]) => getServiceContext(...args),
    restartService: vi.fn(),
    suspendService: vi.fn(),
    snapshotService: vi.fn(),
    updateSshKey: vi.fn(),
    updateHostname: vi.fn(),
    updateFirewallRules: vi.fn(),
    reinstallOS: vi.fn(),
  },
}));

vi.mock('@/lib/dns/powerdns', () => ({
  PowerDNSClient: class {
    addRecord = vi.fn();
    deleteRecord = vi.fn();
  },
}));

vi.mock('@/lib/provisioning/mail', () => ({
  provisionMailbox: vi.fn(),
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

function ownerAuth(userId = OWNER_ID) {
  return {
    ok: true as const,
    userId,
    user: { ...ownerUser, id: userId },
    supabase: sessionClient,
  };
}

function expectNoStoredPassword(payload: unknown) {
  const text = JSON.stringify(payload ?? {});
  expect(text).not.toMatch(/ServerActionSecretPass-NEVER-LIST/);
}

function actionRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/server-action/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('server-action allowlists', () => {
  it('uses the owner session client and keeps list selects free of passwords', () => {
    expect(CUSTOMER_SERVICE_LIST_SELECT).not.toMatch(/password|username|manual_setup_notes/);
    expect(CUSTOMER_SERVER_ACTION_SELECT).toMatch(/password|username|manual_setup_notes/);
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/server-action/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/requireAuth/);
    expect(src).toMatch(/customerOwnsService/);
    expect(src).toMatch(/customerMayReceiveCredentials/);
    expect(src).toMatch(/CUSTOMER_SERVICE_LIST_SELECT/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/select\('\*'\)/);
    expect(src).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});

describe('GET /api/portal/server-action', () => {
  beforeEach(() => {
    requireAuth.mockReset();
    getLiveServiceMetrics.mockReset();
    resetPassword.mockReset();
    getServiceContext.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    getLiveServiceMetrics.mockResolvedValue({
      available: false,
      source: 'none',
      reason: 'Live telemetry is unavailable.',
      status: 'active',
    });
    tableResults = {
      hosting_services: { data: deliveredRow, error: null },
    };
  });

  it('returns 401 when the caller is not signed in', async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    });
    const { GET } = await import('@/app/api/portal/server-action/route');
    const res = await GET(new Request(`http://localhost/api/portal/server-action/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
  });

  it('returns 404 when another user loads this service', async () => {
    requireAuth.mockResolvedValue(ownerAuth(OTHER_ID));
    const { GET } = await import('@/app/api/portal/server-action/route');
    const res = await GET(new Request(`http://localhost/api/portal/server-action/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(404);
    const body = await res.json();
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
  });

  it('omits stored passwords from the owner GET payload', async () => {
    requireAuth.mockResolvedValue(ownerAuth());
    const { GET } = await import('@/app/api/portal/server-action/route');
    const res = await GET(new Request(`http://localhost/api/portal/server-action/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.service.id).toBe(SERVICE_ID);
    expect(body.service.hostname).toBe('vps-owner.example');
    expect(body.service).not.toHaveProperty('password');
    expect(body.service).not.toHaveProperty('username');
    expect(body.service).not.toHaveProperty('manual_setup_notes');
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
    for (const call of selectCalls) {
      if (call.table === 'hosting_services') {
        expect(call.cols).not.toMatch(/\*|password|username|manual_setup_notes/);
      }
    }
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
  });
});

describe('POST /api/portal/server-action reset_password', () => {
  beforeEach(() => {
    requireAuth.mockReset();
    getLiveServiceMetrics.mockReset();
    resetPassword.mockReset();
    getServiceContext.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    resetPassword.mockResolvedValue({
      success: true,
      password: NEW_PASSWORD,
      syncedToBackend: true,
    });
    tableResults = {
      hosting_services: { data: deliveredRow, error: null },
    };
  });

  it('returns 401 when the caller is not signed in', async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    });
    const { POST } = await import('@/app/api/portal/server-action/route');
    const res = await POST(actionRequest({ serviceId: SERVICE_ID, action: 'reset_password' }));
    expect(res.status).toBe(401);
    expect(resetPassword).not.toHaveBeenCalled();
    const body = await res.json();
    expectNoStoredPassword(body);
  });

  it('returns 404 when another user resets this service', async () => {
    requireAuth.mockResolvedValue(ownerAuth(OTHER_ID));
    const { POST } = await import('@/app/api/portal/server-action/route');
    const res = await POST(actionRequest({ serviceId: SERVICE_ID, action: 'reset_password' }));
    expect(res.status).toBe(404);
    expect(resetPassword).not.toHaveBeenCalled();
    const body = await res.json();
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
  });

  it('rejects an undelivered reset and does not return a password', async () => {
    requireAuth.mockResolvedValue(ownerAuth());
    tableResults.hosting_services = {
      data: { ...deliveredRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' },
      error: null,
    };
    const { POST } = await import('@/app/api/portal/server-action/route');
    const res = await POST(actionRequest({ serviceId: SERVICE_ID, action: 'reset_password' }));
    expect(res.status).toBe(409);
    expect(resetPassword).not.toHaveBeenCalled();
    const body = await res.json();
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
  });

  it('returns the new password once to the delivered owner and never the stored password', async () => {
    requireAuth.mockResolvedValue(ownerAuth());
    const { POST } = await import('@/app/api/portal/server-action/route');
    const res = await POST(actionRequest({ serviceId: SERVICE_ID, action: 'reset_password' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.password).toBe(NEW_PASSWORD);
    expectNoStoredPassword(body);
    expect(resetPassword).toHaveBeenCalledTimes(1);
    expect(resetPassword.mock.calls[0][0]).toBe(SERVICE_ID);
  });

  it('fails honestly when the hosting panel adapter is missing', async () => {
    requireAuth.mockResolvedValue(ownerAuth());
    tableResults.hosting_services = {
      data: { ...deliveredRow, provisioning_mode: 'manual', adapter: 'manual' },
      error: null,
    };
    const { POST } = await import('@/app/api/portal/server-action/route');
    const res = await POST(actionRequest({ serviceId: SERVICE_ID, action: 'reset_password' }));
    expect(res.status).toBe(409);
    expect(resetPassword).not.toHaveBeenCalled();
    const body = await res.json();
    expectNoStoredPassword(body);
    expect(JSON.stringify(body)).not.toMatch(/"password"\s*:/);
  });
});
