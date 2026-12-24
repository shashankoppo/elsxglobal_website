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
  q.in = vi.fn(self);
  q.order = vi.fn(self);
  q.limit = vi.fn(async () => result);
  q.maybeSingle = vi.fn(async () => result);
  return q;
}

let nsListResult: QueryResult = { data: [], error: null };
let nsDetailResult: QueryResult = { data: null, error: null };
let entryListResult: QueryResult = { data: [], error: null };
let keyDetailResult: QueryResult = { data: null, error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'cloud_kv_entries') {
      const q = queryChain(entryListResult);
      q.maybeSingle = vi.fn(async () => keyDetailResult);
      q.limit = vi.fn(async () => entryListResult);
      return q;
    }
    const q = queryChain(nsListResult);
    q.maybeSingle = vi.fn(async () => nsDetailResult);
    q.limit = vi.fn(async () => nsListResult);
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

const leakyNamespace = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  name: 'app-config',
  description: 'Checkout flags',
  api_key: 'ns-secret-key',
  created_at: '2026-12-01T00:00:00.000Z',
};

const leakyEntry = {
  id: '44444444-4444-4444-8444-444444444444',
  namespace_id: leakyNamespace.id,
  user_id: leakyNamespace.user_id,
  key: 'checkout:flag',
  value: 'sk_live_customer_secret_value',
  expires_at: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-02T00:00:00.000Z',
};

describe('admin kv inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    nsListResult = { data: [], error: null };
    nsDetailResult = { data: null, error: null };
    entryListResult = { data: [], error: null };
    keyDetailResult = { data: null, error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-kv-inventory' }),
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
        body: JSON.stringify({ action: 'list-kv-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without dumping stored values or API keys', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    nsListResult = { data: [leakyNamespace], error: null };
    entryListResult = { data: [leakyEntry], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-kv-inventory', includeKeys: true }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/app-config/);
    expect(payload).toMatch(/checkout:flag/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/sk_live_customer_secret_value|ns-secret-key|api_key/i);
    expect(body.data.namespaces).toHaveLength(1);
    expect(body.data.namespaces[0].name).toBe('app-config');
    expect(body.data.namespaces[0]).not.toHaveProperty('api_key');
    expect(body.data.keys[0]).not.toHaveProperty('value');
    expect(body.data.namespaces[0].edgeReplication).toBeNull();
    expect(body.data.store.edge).toBe(false);
    expect(body.data.store.replication).toBe(false);
    expect(body.data.adapterDetail).toMatch(/not a globally replicated edge KV/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    nsListResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-kv-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.namespaces).toEqual([]);
    expect(emptyBody.data.adapterDetail).toMatch(/does not publish latency maps/);

    nsListResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-kv-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/KV inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.namespaces).toBeUndefined();
  });

  it('shows a stored value only on explicit key detail', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    nsDetailResult = { data: leakyNamespace, error: null };
    entryListResult = { data: [leakyEntry], error: null };
    keyDetailResult = { data: leakyEntry, error: null };
    const { POST } = await import('@/app/api/admin/route');

    const listed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-kv-inventory',
          namespaceId: leakyNamespace.id,
        }),
      }),
    );
    expect(listed.status).toBe(200);
    const listedBody = await listed.json();
    expect(JSON.stringify(listedBody)).not.toMatch(/sk_live_customer_secret_value|ns-secret-key/i);
    expect(listedBody.data.keys[0].key).toBe('checkout:flag');
    expect(listedBody.data.keys[0]).not.toHaveProperty('value');

    const opened = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-kv-inventory',
          namespaceId: leakyNamespace.id,
          key: 'checkout:flag',
        }),
      }),
    );
    expect(opened.status).toBe(200);
    const openedBody = await opened.json();
    expect(openedBody.data.entry.key).toBe('checkout:flag');
    expect(openedBody.data.entry.value).toBe('sk_live_customer_secret_value');
    expect(JSON.stringify(openedBody)).not.toMatch(/ns-secret-key|api_key/i);
    expect(openedBody.data.store.replication).toBe(false);
  });
});
