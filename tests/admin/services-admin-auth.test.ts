import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.in = vi.fn(async () => result);
  q.update = vi.fn(self);
  q.order = vi.fn(() => Promise.resolve(result));
  q.limit = vi.fn(async () => result);
  q.maybeSingle = vi.fn(async () => result);
  q.insert = vi.fn(async () => ({ data: null, error: null }));
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

let servicesResult: QueryResult = { data: [], error: null };
let ordersResult: QueryResult = { data: [], error: null };
let revealResult: QueryResult = { data: null, error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'hosting_orders') return queryChain(ordersResult);
    if (table === 'admin_activity_log') return queryChain({ data: null, error: null });
    if (table === 'pam_grants') {
      return queryChain({
        data: [{
          action: 'reveal-service-credentials',
          status: 'active',
          expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
        }],
        error: null,
      });
    }
    const q = queryChain(servicesResult);
    q.maybeSingle = vi.fn(async () => revealResult);
    return q;
  }),
  auth: { admin: { getUserById: vi.fn() } },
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

const staffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ops@example.com',
  app_metadata: { role: 'ops_admin' },
  user_metadata: { role: 'customer' },
};

const readonlyUser = {
  id: '11111111-1111-4111-8111-111111111112',
  email: 'reader@example.com',
  app_metadata: { role: 'readonly_admin' },
  user_metadata: { role: 'customer' },
};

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
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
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

describe('admin list-services credential auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    createServiceClient.mockClear();
    servicesResult = { data: [], error: null };
    ordersResult = { data: [], error: null };
    revealResult = { data: null, error: null };
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const list = await postAdmin('list-services');
    expect(list.status).toBe(401);
  });

  it('rejects a signed-in customer with 403', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: '22222222-2222-4222-8222-222222222222',
          email: 'customer@example.com',
          app_metadata: { role: 'customer' },
          user_metadata: { role: 'admin' },
        },
      },
      error: null,
    });
    const res = await postAdmin('list-services');
    expect(res.status).toBe(403);
  });

  it('lets staff list services without password fields', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    servicesResult = { data: [leakyRow], error: null };
    ordersResult = {
      data: [{ id: leakyRow.order_id, user_id: leakyRow.user_id, user_email: 'owner@example.com', status: 'paid' }],
      error: null,
    };
    const res = await postAdmin('list-services');
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/vps-staff.example/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/CustomerSecretPass-NEVER-LIST|"password"|manual_setup_notes/i);
    expect(body.data[0]).not.toHaveProperty('password');
    expect(body.data[0]).not.toHaveProperty('username');
    expect(body.data[0]).not.toHaveProperty('manual_setup_notes');
    expect(body.data[0].credential_pending).toBe(true);
    expect(body.data[0].hostname).toBe('vps-staff.example');
  });

  it('keeps reveal and deliver staff-only', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    expect((await postAdmin('reveal-service-credentials', { serviceId: leakyRow.id })).status).toBe(401);
    expect((await postAdmin('deliver-credentials', { serviceId: leakyRow.id })).status).toBe(401);

    getUser.mockResolvedValue({
      data: {
        user: {
          id: '22222222-2222-4222-8222-222222222222',
          email: 'customer@example.com',
          app_metadata: { role: 'customer' },
          user_metadata: { role: 'admin' },
        },
      },
      error: null,
    });
    expect((await postAdmin('reveal-service-credentials', { serviceId: leakyRow.id })).status).toBe(403);
    expect((await postAdmin('deliver-credentials', { serviceId: leakyRow.id })).status).toBe(403);

    getUser.mockResolvedValue({ data: { user: readonlyUser }, error: null });
    expect((await postAdmin('reveal-service-credentials', { serviceId: leakyRow.id })).status).toBe(403);
    expect((await postAdmin('deliver-credentials', { serviceId: leakyRow.id })).status).toBe(403);
  });

  it('lets ops staff reveal credentials for one service', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    revealResult = { data: leakyRow, error: null };
    const res = await postAdmin('reveal-service-credentials', { serviceId: leakyRow.id });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.password).toBe(FULL_PASSWORD);
    expect(body.data.username).toBe('root');
    expect(body.data.id).toBe(leakyRow.id);
  });

  it('blocks ops reveal without a live PAM grant', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    createServiceClient.mockImplementation(() => ({
      from: vi.fn((table: string) => {
        if (table === 'pam_grants') return queryChain({ data: [], error: null });
        if (table === 'hosting_orders') return queryChain(ordersResult);
        if (table === 'admin_activity_log') return queryChain({ data: null, error: null });
        const q = queryChain(servicesResult);
        q.maybeSingle = vi.fn(async () => revealResult);
        return q;
      }),
      auth: { admin: { getUserById: vi.fn() } },
    }));
    const res = await postAdmin('reveal-service-credentials', { serviceId: leakyRow.id });
    expect(res.status).toBe(403);
  });
});
