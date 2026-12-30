import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.order = vi.fn(async () => result);
  q.limit = vi.fn(async () => result);
  q.maybeSingle = vi.fn(async () => result);
  q.update = vi.fn(self);
  q.upsert = vi.fn(async () => ({ error: null }));
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

let listResult: QueryResult = { data: [], error: null };

const livePam = {
  data: [{ action: 'set-node-api-key', status: 'active', expires_at: new Date(Date.now() + 60 * 60_000).toISOString() }],
  error: null,
};

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => queryChain(table === 'pam_grants' ? livePam : listResult)),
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

const FULL_SECRET = 'PVEAPIToken=root@pam!THISISAFULLNODESECRET99';

const leakyRow = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'mumbai-pve-1',
  provider_type: 'proxmox',
  hostname: 'pve.internal.example',
  ip_address: '203.0.113.10',
  status: 'online',
  region: 'Mumbai (ap-west-in)',
  api_key: FULL_SECRET,
  password: 'node-root-password',
  token: 'node-bearer-token',
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('admin infrastructure nodes auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    createServiceClient.mockClear();
    listResult = { data: [], error: null };
    livePam.data = [{ action: 'set-node-api-key', status: 'active', expires_at: new Date(Date.now() + 60 * 60_000).toISOString() }];
  });

  it('rejects unauthenticated get-nodes with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'get-nodes' }),
      }),
    );
    expect(res.status).toBe(401);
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
        body: JSON.stringify({ action: 'get-nodes' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list nodes without API keys, tokens, or passwords', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'get-nodes' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/mumbai-pve-1/);
    expect(payload).toMatch(/Configured/);
    expect(payload).not.toMatch(/THISISAFULLNODESECRET99|node-root-password|node-bearer-token/);
    expect(body.data[0]).not.toHaveProperty('api_key');
    expect(body.data[0]).not.toHaveProperty('password');
    expect(body.data[0]).not.toHaveProperty('token');
    expect(body.data[0].api_key_configured).toBe(true);
    expect(body.data[0].api_key_label).toBe('Configured');
    expect(body.data[0].api_key_masked).toBe('PVEA…ET99');
    expect(body.data[0].hostname).toBe('pve.internal.example');
  });

  it('does not echo a stored or submitted node key after set-node-api-key', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'set-node-api-key',
          id: leakyRow.id,
          api_key: 'PVEAPIToken=root@pam!NEWNODESECRETVALUE88',
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).not.toMatch(/NEWNODESECRETVALUE88|THISISAFULLNODESECRET99|"api_key"/);
    expect(body.data.api_key_configured).toBe(true);
    expect(body.data.api_key_masked).toBe('PVEA…UE88');
  });

  it('blocks ops set-node-api-key without a live PAM grant', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    livePam.data = [];
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'set-node-api-key',
          id: leakyRow.id,
          api_key: 'PVEAPIToken=root@pam!NEWNODESECRETVALUE88',
        }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
