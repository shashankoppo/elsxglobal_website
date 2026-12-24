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

let policyListResult: QueryResult = { data: [], error: null };
let policyDetailResult: QueryResult = { data: null, error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn(() => {
    const q = queryChain(policyListResult);
    q.maybeSingle = vi.fn(async () => policyDetailResult);
    q.limit = vi.fn(async () => policyListResult);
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

const leakyPolicy = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  org_id: '44444444-4444-4444-8444-444444444444',
  name: 'marketing-cache',
  domain: 'cdn.example.com',
  origin_url: 'https://origin.example.com/',
  cache_ttl_seconds: 3600,
  status: 'draft',
  provider: 'manual',
  external_id: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-02T00:00:00.000Z',
  metadata: { api_key: 'cdn-secret', cache_hit_rate: 0.98, pops: ['bom'] },
  password: 'policy-secret',
};

describe('admin cdn inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    policyListResult = { data: [], error: null };
    policyDetailResult = { data: null, error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-cdn-inventory' }),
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
        body: JSON.stringify({ action: 'list-cdn-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without dumping metadata or inventing a CDN fleet', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    policyListResult = { data: [leakyPolicy], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-cdn-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/marketing-cache/);
    expect(payload).toMatch(/cdn.example.com/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/cdn-secret|policy-secret|cache_hit_rate|0\.98/i);
    expect(body.data.policies).toHaveLength(1);
    expect(body.data.policies[0].name).toBe('marketing-cache');
    expect(body.data.policies[0].cacheTtlSeconds).toBe(3600);
    expect(body.data.policies[0].domain).toBe('cdn.example.com');
    expect(body.data.policies[0]).not.toHaveProperty('metadata');
    expect(body.data.policies[0].cacheHitRate).toBeNull();
    expect(body.data.policies[0].pops).toBeNull();
    expect(body.data.adapter.fleet).toBe(false);
    expect(body.data.adapter.cacheHits).toBe(false);
    expect(body.data.adapter.popMap).toBe(false);
    expect(body.data.adapterDetail).toMatch(/live CDN|cache hit rates|PoP map/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    policyListResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-cdn-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.policies).toEqual([]);
    expect(emptyBody.data.adapterDetail).toMatch(/does not push to a live CDN/);

    policyListResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-cdn-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/CDN inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.policies).toBeUndefined();
  });

  it('shows stored policy fields on detail without a live edge claim', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    policyDetailResult = { data: leakyPolicy, error: null };
    const { POST } = await import('@/app/api/admin/route');

    const listed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-cdn-inventory',
          policyId: leakyPolicy.id,
        }),
      }),
    );
    expect(listed.status).toBe(200);
    const listedBody = await listed.json();
    expect(JSON.stringify(listedBody)).not.toMatch(/cdn-secret|policy-secret|cache_hit_rate|0\.98/i);
    expect(listedBody.data.policy.name).toBe('marketing-cache');
    expect(listedBody.data.policy.originUrl).toBe('https://origin.example.com/');
    expect(listedBody.data.policy.cacheTtlSeconds).toBe(3600);
    expect(listedBody.data.policy).not.toHaveProperty('metadata');
    expect(listedBody.data.policy.cacheHitRate).toBeNull();
    expect(listedBody.data.adapter.fleet).toBe(false);
    expect(listedBody.data.adapter.popMap).toBe(false);
  });
});
