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

const leakyRow = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  tenant_id: '22222222-2222-4222-8222-222222222222',
  name: 'office-ssh',
  subdomain: 'office-ssh',
  protocol: 'tcp',
  local_port: 22,
  remote_port: 22001,
  status: 'provisioning',
  public_url: 'tunnel.example.test:22001',
  target: 'http://127.0.0.1:22',
  token: 'plaintext-secret-token-value',
  token_hash: 'abc123hashdeadbeef',
  token_prefix: 'abcdef12',
  frpc_config: 'token = plaintext-secret-token-value',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  connected_at: null,
};

describe('admin tunnels inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    listResult = { data: [], error: null };
    detailResult = { data: null, error: null };
    delete process.env.FRP_SERVER_URL;
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-tunnels-inventory' }),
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
        body: JSON.stringify({ action: 'list-tunnels-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without token material', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-tunnels-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/office-ssh/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/plaintext-secret-token-value|abc123hashdeadbeef|abcdef12|token_hash|frpc_config/i);
    expect(body.data.tunnels[0]).not.toHaveProperty('token');
    expect(body.data.tunnels[0]).not.toHaveProperty('token_hash');
    expect(body.data.ingress.fleet).toBe(false);
    expect(body.data.adapterDetail).toMatch(/FRP_SERVER_URL is set/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-tunnels-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.tunnels).toEqual([]);

    listResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-tunnels-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/Tunnel inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.tunnels).toBeUndefined();
  });

  it('omits token material from staff detail', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    detailResult = { data: leakyRow, error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-tunnels-inventory',
          tunnelId: leakyRow.id,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/plaintext-secret-token-value|abc123hashdeadbeef|token_hash/i);
    expect(body.data.tunnel.name).toBe('office-ssh');
  });
});
