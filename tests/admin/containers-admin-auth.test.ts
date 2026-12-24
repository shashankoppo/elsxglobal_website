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

let listResult: QueryResult = { data: [], error: null };
let detailResult: QueryResult = { data: null, error: null };
let workloadResult: QueryResult = { data: [], error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'cloud_container_workloads') return queryChain(workloadResult);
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
  name: 'analytics',
  namespace: 'analytics',
  display_name: 'Analytics',
  plan: 'starter',
  status: 'provisioning',
  node_count: 1,
  cpu_limit: '2',
  memory_limit: '4Gi',
  kubeconfig: 'apiVersion: v1 clusters secret-kube',
  k3s_bearer_token: 'secret-bearer-token',
  registry_password: 'pull-secret-value',
  created_at: '2026-12-01T00:00:00.000Z',
};

const leakyWorkload = {
  id: '44444444-4444-4444-8444-444444444444',
  namespace_id: leakyRow.id,
  user_id: leakyRow.user_id,
  name: 'api',
  image: 'user:pull-secret-value@ghcr.io/acme/api:1.2.3',
  requested_replicas: 2,
  container_port: 8080,
  status: 'recorded',
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('admin containers inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    listResult = { data: [], error: null };
    detailResult = { data: null, error: null };
    workloadResult = { data: [], error: null };
    delete process.env.K3S_API_URL;
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-containers-inventory' }),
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
        body: JSON.stringify({ action: 'list-containers-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without kubeconfig or registry secrets', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    workloadResult = { data: [leakyWorkload], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-containers-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/analytics/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).toMatch(/ghcr.io\/acme\/api:1.2.3/);
    expect(payload).not.toMatch(/secret-kube|secret-bearer-token|pull-secret-value|kubeconfig|k3s_bearer_token|registry_password/i);
    expect(body.data.namespaces[0]).not.toHaveProperty('kubeconfig');
    expect(body.data.namespaces[0].pods).toBeNull();
    expect(body.data.orchestrator.fleet).toBe(false);
    expect(body.data.adapterDetail).toMatch(/K3S_API_URL is set/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-containers-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.namespaces).toEqual([]);

    listResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-containers-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/Container inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.namespaces).toBeUndefined();
  });

  it('omits secrets from staff detail and does not invent replicas', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    detailResult = { data: leakyRow, error: null };
    workloadResult = { data: [leakyWorkload], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-containers-inventory',
          namespaceId: leakyRow.id,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/secret-kube|secret-bearer-token|pull-secret-value|kubeconfig/i);
    expect(body.data.namespace.namespace).toBe('analytics');
    expect(body.data.workloads[0].image).toBe('ghcr.io/acme/api:1.2.3');
    expect(body.data.workloads[0].observedReplicas).toBeNull();
    expect(body.data.namespace.pods).toBeNull();
  });
});
