import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const getUserById = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.order = vi.fn(self);
  q.limit = vi.fn(async () => result);
  q.maybeSingle = vi.fn(async () => result);
  return q;
}

let listResult: QueryResult = { data: [], error: null };
let detailResult: QueryResult = { data: null, error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn(() => {
    const q = queryChain(listResult);
    q.maybeSingle = vi.fn(async () => detailResult);
    q.limit = vi.fn(async () => listResult);
    return q;
  }),
  auth: { admin: { getUserById } },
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

const FULL_PASSWORD = 'CustomerSecretPass-NEVER-LIST';

const leakyRow = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  org_id: '44444444-4444-4444-8444-444444444444',
  plan_id: 'vps-standard',
  plan_name: 'VPS Standard',
  hostname: 'vps-staff.example',
  status: 'pending_provisioning',
  setup_status: 'awaiting_credentials',
  provisioning_mode: 'manual',
  adapter: '',
  location: 'pune',
  password: FULL_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

describe('admin hosting-power inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    listResult = { data: [], error: null };
    detailResult = { data: null, error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-hosting-power-inventory' }),
      }),
    );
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
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-hosting-power-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without customer passwords and with power not live', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-hosting-power-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/vps-staff.example/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).toMatch(/Staff-managed/);
    expect(payload).not.toMatch(/CustomerSecretPass-NEVER-LIST|"password"|manual_setup_notes/i);
    expect(body.data.services[0]).not.toHaveProperty('password');
    expect(body.data.services[0]).not.toHaveProperty('username');
    expect(body.data.services[0]).not.toHaveProperty('manual_setup_notes');
    expect(body.data.services[0].powerLive).toBe(false);
    expect(body.data.services[0].staffManaged).toBe(true);
    expect(body.data.services[0].firewallLive).toBe(false);
    expect(body.data.services[0].metricsCollected).toBe(false);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-hosting-power-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.services).toEqual([]);

    listResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-hosting-power-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/Hosting service inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.services).toBeUndefined();
  });

  it('omits passwords from staff detail and keeps power not live on staff-managed rows', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    detailResult = { data: leakyRow, error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-hosting-power-inventory',
          serviceId: leakyRow.id,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/CustomerSecretPass-NEVER-LIST|"password"|manual_setup_notes/i);
    expect(body.data.service.hostname).toBe('vps-staff.example');
    expect(body.data.service.powerLive).toBe(false);
    expect(body.data.service.credentialLabel).toMatch(/Waiting for staff to deliver credentials/);
  });
});
