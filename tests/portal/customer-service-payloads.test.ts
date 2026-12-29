import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  CUSTOMER_SERVICE_CONSOLE_SELECT,
  CUSTOMER_SERVICE_DETAIL_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT,
  customerMayReceiveCredentials,
  customerSafeServiceRows,
  customerServicesPayloadLeaksSecret,
} from '@/lib/portal/customerServices';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();
const requireAuth = vi.fn();

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.ilike = vi.fn(self);
  q.in = vi.fn(self);
  q.order = vi.fn(self);
  q.limit = vi.fn(self);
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

const FULL_PASSWORD = 'CustomerSecretPass-NEVER-LIST';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const SERVICE_ID = '33333333-3333-4333-8333-333333333333';

const leakyRow = {
  id: SERVICE_ID,
  user_id: OWNER_ID,
  org_id: '55555555-5555-4555-8555-555555555555',
  order_id: '44444444-4444-4444-8444-444444444444',
  plan_id: 'vps-standard',
  plan_name: 'VPS Standard',
  hostname: 'vps-owner.example',
  status: 'active',
  setup_status: 'ready',
  provisioning_mode: 'manual',
  location: 'pune',
  password: FULL_PASSWORD,
  username: 'root',
  ssh_public_key: 'ssh-ed25519 AAAA',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  ip_address: '203.0.113.10',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

let tableResults: Record<string, QueryResult> = {};
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => {
    const q = queryChain(tableResults[table] || { data: [], error: null });
    const originalEq = q.eq as (...args: unknown[]) => unknown;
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
    throw new Error('purchases must not open a service-role client');
  },
}));

vi.mock('@/lib/supabase/auth-helpers', () => ({
  requireAuth: () => requireAuth(),
}));

vi.mock('@/lib/billing/subscriptionLifecycle', () => ({
  syncUserSubscriptions: vi.fn(async () => undefined),
}));

vi.mock('@/lib/console/guacamole', () => ({
  resolveServiceConsole: () => ({ url: null, mode: 'none', reason: null }),
  isBoundConsoleUrl: (value: unknown) => /^https?:\/\//i.test(String(value || '')) && /\/#\/client\//.test(String(value || '')),
  isLaunchableConsoleUrl: (value: unknown) => /^https?:\/\//i.test(String(value || '')),
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

function expectNoListSecrets(payload: unknown) {
  const text = JSON.stringify(payload);
  expect(text).not.toMatch(/CustomerSecretPass-NEVER-LIST/);
  expect(customerServicesPayloadLeaksSecret(payload)).toBe(false);
}

describe('customer hosting_services payload allowlists', () => {
  it('keeps credential columns out of the list select', () => {
    expect(CUSTOMER_SERVICE_LIST_SELECT).toMatch(/hostname|plan_name|status|ip_address/);
    expect(CUSTOMER_SERVICE_LIST_SELECT).not.toMatch(/password|username|manual_setup_notes|ssh_public_key/);
    expect(CUSTOMER_SERVICE_DETAIL_SELECT).toMatch(/password|username|manual_setup_notes/);
    expect(CUSTOMER_SERVICE_CONSOLE_SELECT).toMatch(/password|username|manual_setup_notes|web_console_url/);
    expect(CUSTOMER_SERVICE_CONSOLE_SELECT).not.toMatch(/\*/);
  });

  it('strips secrets from list rows even when the database returns them', () => {
    const rows = customerSafeServiceRows([leakyRow]);
    expect(rows[0].hostname).toBe('vps-owner.example');
    expect(rows[0]).not.toHaveProperty('password');
    expect(rows[0]).not.toHaveProperty('username');
    expect(rows[0]).not.toHaveProperty('manual_setup_notes');
    expectNoListSecrets(rows);
  });

  it('allows credentials only for the owning delivered service', () => {
    expect(customerMayReceiveCredentials(leakyRow, OWNER_ID)).toBe(true);
    expect(customerMayReceiveCredentials(leakyRow, OTHER_ID)).toBe(false);
    expect(
      customerMayReceiveCredentials(
        { ...leakyRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' },
        OWNER_ID,
      ),
    ).toBe(false);
  });

  it('stops in-scope customer routes and pages from selecting full hosting_services rows', () => {
    const files = [
      'app/api/portal/purchases/route.ts',
      'app/api/portal/services/[id]/route.ts',
      'app/api/portal/service-console/route.ts',
      'app/api/portal/server-action/route.ts',
      'app/api/cloud/vps/route.ts',
      'app/(portal)/portal/dashboard/page.tsx',
      'app/(portal)/portal/service/page.tsx',
      'store/portalStore.ts',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(src, rel).not.toMatch(/from\('hosting_services'\)[\s\S]{0,80}select\('\*'\)/);
      expect(src, rel).not.toMatch(/hosting_services'\)\.select\('\*'\)/);
    }
    const purchases = fs.readFileSync(path.join(ROOT, 'app/api/portal/purchases/route.ts'), 'utf8');
    expect(purchases).toMatch(/createUserScopedClient/);
    expect(purchases).not.toMatch(/createServiceClient\s*\(/);
    expect(purchases).toMatch(/CUSTOMER_SERVICE_LIST_SELECT/);
  });
});

describe('GET /api/portal/purchases', () => {
  beforeEach(() => {
    getUser.mockReset();
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    tableResults = {
      organization_members: { data: [], error: null },
      hosting_orders: { data: [], error: null },
      hosting_services: { data: [leakyRow], error: null },
      hosting_invoices: { data: [], error: null },
      hosting_subscriptions: { data: [], error: null },
    };
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/purchases/route');
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('omits passwords from the purchases list even if a full row is returned', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/purchases/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.services[0].hostname).toBe('vps-owner.example');
    expect(body.services[0]).not.toHaveProperty('password');
    expect(body.services[0]).not.toHaveProperty('username');
    expect(body.services[0]).not.toHaveProperty('manual_setup_notes');
    expectNoListSecrets({ services: body.services });
    expect(eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID)).toBe(
      true,
    );
  });

  it('does not return another user service row from a mismatched owner check on detail', async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      userId: OTHER_ID,
      user: { id: OTHER_ID, email: 'other@example.com', isAdmin: false },
      supabase: {
        from: vi.fn(() => queryChain({ data: leakyRow, error: null })),
      },
    });
    const { GET } = await import('@/app/api/portal/services/[id]/route');
    const res = await GET(new Request(`http://localhost/api/portal/services/${SERVICE_ID}`), {
      params: { id: SERVICE_ID },
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/CustomerSecretPass-NEVER-LIST/);
  });
});

describe('GET /api/portal/services/[id]', () => {
  beforeEach(() => {
    requireAuth.mockReset();
  });

  it('returns 401 when the caller is not signed in', async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    });
    const { GET } = await import('@/app/api/portal/services/[id]/route');
    const res = await GET(new Request(`http://localhost/api/portal/services/${SERVICE_ID}`), {
      params: { id: SERVICE_ID },
    });
    expect(res.status).toBe(401);
  });

  it('returns delivered credentials to the owning session', async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      userId: OWNER_ID,
      user: { id: OWNER_ID, email: 'owner@example.com', isAdmin: false },
      supabase: {
        from: vi.fn((table: string) => {
          if (table === 'hosting_services') return queryChain({ data: leakyRow, error: null });
          return queryChain({ data: table === 'hosting_invoices' ? [] : null, error: null });
        }),
      },
    });
    const { GET } = await import('@/app/api/portal/services/[id]/route');
    const res = await GET(new Request(`http://localhost/api/portal/services/${SERVICE_ID}`), {
      params: { id: SERVICE_ID },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    const detail = body.data || body;
    expect(detail.kind).toBe('service');
    expect(detail.credentials.password).toBe(FULL_PASSWORD);
    expect(detail.credentials.login).toBe('root');
    expect(detail.service.hostname).toBe('vps-owner.example');
  });

  it('hides credentials until delivery even for the owner', async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      userId: OWNER_ID,
      user: { id: OWNER_ID, email: 'owner@example.com', isAdmin: false },
      supabase: {
        from: vi.fn((table: string) => {
          if (table === 'hosting_services') {
            return queryChain({
              data: { ...leakyRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' },
              error: null,
            });
          }
          return queryChain({ data: table === 'hosting_invoices' ? [] : null, error: null });
        }),
      },
    });
    const { GET } = await import('@/app/api/portal/services/[id]/route');
    const res = await GET(new Request(`http://localhost/api/portal/services/${SERVICE_ID}`), {
      params: { id: SERVICE_ID },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    const detail = body.data || body;
    expect(detail.credentials.password).toBeNull();
    expect(detail.credentials.login).toBeNull();
    expect(detail.console.url).toBeNull();
    expect(JSON.stringify(detail.credentials)).not.toMatch(/CustomerSecretPass-NEVER-LIST/);
  });
});
