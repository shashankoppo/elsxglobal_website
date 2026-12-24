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
let recordResult: QueryResult = { data: [], error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'cloud_dns_records') return queryChain(recordResult);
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

vi.mock('@/lib/dns/powerdns', () => ({
  PowerDNSClient: class {
    async isConfigured() {
      return false;
    }
    async listZones() {
      return { success: false };
    }
  },
}));

const staffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ops@example.com',
  app_metadata: { role: 'ops_admin' },
  user_metadata: { role: 'customer' },
};

const leakyZone = {
  id: '33333333-3333-4333-8333-333333333333',
  tenant_id: '22222222-2222-4222-8222-222222222222',
  domain: 'customer.example',
  status: 'pending_delegation',
  nameservers: ['ns1.vaulthost.cloud', 'ns2.vaulthost.cloud'],
  dnssec_status: 'disabled',
  powerdns_api_key: 'pdns-secret-key',
  api_key: 'another-secret',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

const leakyRecord = {
  id: '44444444-4444-4444-8444-444444444444',
  zone_id: leakyZone.id,
  tenant_id: leakyZone.tenant_id,
  type: 'A',
  name: 'www',
  content: '203.0.113.10',
  ttl: 300,
  priority: null,
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('admin dns inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    listResult = { data: [], error: null };
    detailResult = { data: null, error: null };
    recordResult = { data: [], error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-dns-inventory' }),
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
        body: JSON.stringify({ action: 'list-dns-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without PowerDNS API keys or dummy zones', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyZone], error: null };
    recordResult = { data: [{ zone_id: leakyZone.id }], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-dns-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/customer\.example/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/pdns-secret-key|another-secret|powerdns_api_key/i);
    expect(body.data.zones).toHaveLength(1);
    expect(body.data.zones[0].domain).toBe('customer.example');
    expect(body.data.zones[0]).not.toHaveProperty('api_key');
    expect(body.data.zones[0].publicResolution).toBeNull();
    expect(body.data.powerdns.fleet).toBe(false);
    expect(body.data.powerdns.anycast).toBe(false);
    expect(body.data.adapterDetail).toMatch(/PowerDNS URL and API key are set/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-dns-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.zones).toEqual([]);
    expect(emptyBody.data.adapterDetail).toMatch(/does not invent dummy zones/);

    listResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-dns-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/DNS inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.zones).toBeUndefined();
  });

  it('omits secrets from staff detail and lists stored records', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    detailResult = { data: leakyZone, error: null };
    recordResult = { data: [leakyRecord], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-dns-inventory',
          zoneId: leakyZone.id,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/pdns-secret-key|another-secret|powerdns_api_key/i);
    expect(body.data.zone.domain).toBe('customer.example');
    expect(body.data.records[0].type).toBe('A');
    expect(body.data.records[0].content).toBe('203.0.113.10');
    expect(body.data.records[0].ttl).toBe(300);
    expect(body.data.records[0].publicResolution).toBeNull();
    expect(body.data.zone.publicResolution).toBeNull();
  });
});
