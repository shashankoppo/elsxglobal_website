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
  q.insert = vi.fn(async () => ({ data: null, error: null }));
  q.update = vi.fn(self);
  q.delete = vi.fn(self);
  return q;
}

let listResult: QueryResult = { data: [], error: null };

const getServiceRoleClient = vi.fn(() => ({
  from: vi.fn(() => queryChain(listResult)),
  auth: { admin: { getUserById } },
}));

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => createUserScopedClient(),
}));

vi.mock('@/lib/supabase/service-role', () => ({
  getServiceRoleClient: () => getServiceRoleClient(),
}));

describe('admin catalog inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    getServiceRoleClient.mockClear();
    listResult = { data: [], error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/admin/catalog/route');
    const res = await GET(new Request('http://localhost/api/admin/catalog/?kind=logs') as never);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/supabase-db|stack|column/i);
  });

  it('rejects a signed-in customer even if user_metadata claims admin', async () => {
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
    const { GET } = await import('@/app/api/admin/catalog/route');
    const res = await GET(new Request('http://localhost/api/admin/catalog/?kind=logs') as never);
    expect(res.status).toBe(403);
  });

  it('lets staff read inventory and keeps an empty desk empty', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'ops@example.com',
          app_metadata: { role: 'ops_admin' },
          user_metadata: { role: 'customer' },
        },
      },
      error: null,
    });
    const { GET } = await import('@/app/api/admin/catalog/route');
    const res = await GET(new Request('http://localhost/api/admin/catalog/?kind=logs') as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.records).toEqual([]);
    expect(body.data.honesty.metrics).toBe(false);
  });

  it('blocks readonly staff from disable or delete', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'reader@example.com',
          app_metadata: { admin_role: 'readonly_admin' },
          user_metadata: { role: 'admin' },
        },
      },
      error: null,
    });
    const { POST } = await import('@/app/api/admin/catalog/route');
    const res = await POST(
      new Request('http://localhost/api/admin/catalog/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'logs',
          id: '33333333-3333-4333-8333-333333333333',
          action: 'disable',
        }),
      }) as never,
    );
    expect(res.status).toBe(403);
  });
});
