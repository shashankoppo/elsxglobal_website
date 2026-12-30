import { beforeEach, describe, expect, it, vi } from 'vitest';
import { staffServicesPayloadLeaksSecret } from '@/lib/admin/servicesDesk';

const getUser = vi.fn();
const getUserById = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.or = vi.fn(self);
  q.in = vi.fn(self);
  q.order = vi.fn(self);
  q.limit = vi.fn(self);
  q.update = vi.fn(self);
  q.insert = vi.fn(self);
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

const leakyRow = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  order_id: '44444444-4444-4444-8444-444444444444',
  plan_id: 'vps-standard',
  plan_name: 'VPS Standard',
  hostname: 'vps-staff.example',
  status: 'pending_provisioning',
  setup_status: 'awaiting_credentials',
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

const leakyOrder = {
  id: leakyRow.order_id,
  user_id: leakyRow.user_id,
  user_email: 'owner@example.com',
  plan_name: 'VPS Standard',
  status: 'paid',
  total: 1480,
  created_at: leakyRow.created_at,
};

let tableResults: Record<string, QueryResult> = {};

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => queryChain(tableResults[table] || { data: [], error: null })),
  auth: {
    admin: {
      getUserById,
      listUsers: vi.fn(async () => ({ data: { users: [] }, error: null })),
    },
  },
}));

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => createUserScopedClient(),
  createServiceClient: () => createServiceClient(),
}));

vi.mock('@/lib/admin/actions/dispatch', async () => {
  const actual = await vi.importActual<typeof import('@/lib/admin/actions/dispatch')>(
    '@/lib/admin/actions/dispatch',
  );
  return {
    ...actual,
    dispatchSlicedAdminAction: async () => null,
  };
});

vi.mock('@/lib/provisioning/ProvisioningEngine', () => ({
  ProvisioningEngine: {
    provisionService: vi.fn(async () => undefined),
    suspendService: vi.fn(async () => undefined),
  },
}));

vi.mock('@/lib/mail', () => ({
  emitMailEvent: vi.fn(async () => undefined),
}));

vi.mock('@/lib/db/pgFallback', async () => {
  const actual = await vi.importActual<typeof import('@/lib/db/pgFallback')>('@/lib/db/pgFallback');
  return {
    ...actual,
    withPgClient: async () => {
      throw new Error('pg unavailable in unit test');
    },
  };
});

vi.mock('@/lib/notifications', () => ({
  notifyUser: vi.fn(async () => undefined),
}));

vi.mock('@/lib/console/guacamole', () => ({
  buildGuacamoleLaunchUrl: () => null,
  isBoundConsoleUrl: () => false,
  isLaunchableConsoleUrl: () => false,
  normalizeSavedConsoleUrl: () => null,
}));

const staffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ops@example.com',
  app_metadata: { role: 'ops_admin' },
  user_metadata: { role: 'customer' },
};

const usersReader = {
  id: '11111111-1111-4111-8111-111111111113',
  email: 'support@example.com',
  app_metadata: { role: 'support_admin' },
  user_metadata: { role: 'customer' },
};

async function postAdmin(action: string, extra: Record<string, unknown> = {}) {
  const { POST } = await import('@/app/api/admin/route');
  return POST(
    new Request('http://localhost/api/admin', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
    }),
  );
}

function expectNoHostingSecrets(payload: unknown) {
  const text = JSON.stringify(payload);
  expect(text).not.toMatch(/CustomerSecretPass-NEVER-LIST/);
  expect(staffServicesPayloadLeaksSecret(payload)).toBe(false);
}

describe('remaining staff hosting credential payloads', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    getUserById.mockResolvedValue({
      data: { user: { id: leakyRow.user_id, email: 'owner@example.com' } },
      error: null,
    });
    tableResults = {
      hosting_orders: { data: leakyOrder, error: null },
      hosting_services: { data: [leakyRow], error: null },
      hosting_invoices: { data: [], error: null },
      support_tickets: { data: [], error: null },
      credit_notes: { data: [], error: null },
      iam_bindings: { data: [], error: null },
      organization_members: { data: [], error: null },
      reseller_customers: { data: [], error: null },
      admin_activity_log: { data: null, error: null },
      pam_grants: {
        data: [{
          action: 'deliver-credentials',
          status: 'active',
          expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
        }],
        error: null,
      },
      cloud_workers: {
        data: [
          {
            id: 'w1',
            name: 'auth-router',
            script_code: 'export default {}',
            env_vars: { TOKEN: 'worker-secret' },
          },
        ],
        error: null,
      },
    };
  });

  it('strips passwords from order-detail services', async () => {
    const res = await postAdmin('order-detail', { orderId: leakyRow.order_id });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.services[0].hostname).toBe('vps-staff.example');
    expect(body.services[0]).not.toHaveProperty('password');
    expect(body.services[0]).not.toHaveProperty('username');
    expect(body.services[0]).not.toHaveProperty('manual_setup_notes');
    expectNoHostingSecrets(body);
  });

  it('strips passwords from get-user-detail services and order tree', async () => {
    getUser.mockResolvedValue({ data: { user: usersReader }, error: null });
    tableResults.hosting_orders = { data: [leakyOrder], error: null };
    const res = await postAdmin('get-user-detail', { userId: leakyRow.user_id });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.services[0].hostname).toBe('vps-staff.example');
    expect(body.services[0]).not.toHaveProperty('password');
    expect(body.order_tree[0].services[0]).not.toHaveProperty('password');
    expectNoHostingSecrets(body);
  });

  it('does not echo passwords from deliver-credentials', async () => {
    const res = await postAdmin('deliver-credentials', {
      serviceId: leakyRow.id,
      hostname: leakyRow.hostname,
      ip_address: leakyRow.ip_address,
      username: 'root',
      password: FULL_PASSWORD,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBeTruthy();
    expect(body.service).not.toHaveProperty('password');
    expect(body.service).not.toHaveProperty('username');
    expectNoHostingSecrets(body);
  });

  it('does not echo passwords from create-manual-service', async () => {
    const res = await postAdmin('create-manual-service', {
      user_id: leakyRow.user_id,
      plan_name: 'Manual Dedicated Server',
      hostname: 'manual.example',
      username: 'root',
      password: FULL_PASSWORD,
      ip_address: '203.0.113.10',
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).not.toHaveProperty('password');
    expect(body.service).not.toHaveProperty('username');
    expectNoHostingSecrets(body);
  });

  it('does not echo passwords from trigger-provision', async () => {
    const res = await postAdmin('trigger-provision', { serviceId: leakyRow.id });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service.hostname).toBe('vps-staff.example');
    expect(body.service).not.toHaveProperty('password');
    expectNoHostingSecrets(body);
  });

  it('strips hosting passwords from list-cloud-resources fallback', async () => {
    const res = await postAdmin('list-cloud-resources', { resource: 'hosting_services' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data[0].hostname).toBe('vps-staff.example');
    expect(body.data[0]).not.toHaveProperty('password');
    expectNoHostingSecrets(body);
  });

  it('strips worker source from unspecialized list-cloud-resources rows', async () => {
    const res = await postAdmin('list-cloud-resources', { resource: 'workers' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/worker-secret|script_code|env_vars/);
    expect(body.data[0].name).toBe('auth-router');
  });
});
