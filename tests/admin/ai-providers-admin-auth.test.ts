import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const getUserById = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));
const probeLiteLLM = vi.fn();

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
let cfgResult: QueryResult = { data: null, error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'provisioning_settings') {
      const q = queryChain(cfgResult);
      q.maybeSingle = vi.fn(async () => cfgResult);
      return q;
    }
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

vi.mock('@/lib/ai/litellmConfig', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/litellmConfig')>('@/lib/ai/litellmConfig');
  return {
    ...actual,
    probeLiteLLM: (...args: unknown[]) => probeLiteLLM(...args),
  };
});

const staffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ops@example.com',
  app_metadata: { role: 'ops_admin' },
  user_metadata: { role: 'customer' },
};

const FULL_SECRET = 'sk-live-THISISAFULLPROVIDERSECRET99';

const leakyRow = {
  id: '33333333-3333-4333-8333-333333333333',
  tenant_id: '22222222-2222-4222-8222-222222222222',
  provider_id: 'tenant:chat',
  provider_name: 'Tenant chat route',
  default_model: 'chat-small',
  status: 'operational',
  api_key_masked: FULL_SECRET,
  api_key: FULL_SECRET,
  master_key: 'sk-master-SHOULDNEVERAPPEAR',
  spend_limit_usd: 500,
  spend_current_usd: 0,
  rate_limit_tpm: 'proxy',
  rate_limit_rpm: 'proxy',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

describe('admin AI providers inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    probeLiteLLM.mockReset();
    listResult = { data: [], error: null };
    detailResult = { data: null, error: null };
    cfgResult = {
      data: { litellm_base_url: '', litellm_master_key: 'sk-master-SHOULDNEVERAPPEAR' },
      error: null,
    };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
    probeLiteLLM.mockResolvedValue({
      ok: false,
      configured: false,
      reachable: false,
      authenticated: false,
      statusCode: 0,
      latencyMs: 4,
      message: 'internal probe text http://litellm-container:4000',
      suggestedMasterKey: 'sk-master-SHOULDNEVERAPPEAR',
    });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-ai-providers-inventory' }),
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
        body: JSON.stringify({ action: 'list-ai-providers-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without full provider keys', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [leakyRow], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-ai-providers-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/Tenant chat route/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).toMatch(/sk-…ET99/);
    expect(payload).not.toMatch(
      /THISISAFULLPROVIDERSECRET99|SHOULDNEVERAPPEAR|litellm-container|suggestedMasterKey|ai\.elsxglobal\.com/i,
    );
    expect(body.data.providers[0]).not.toHaveProperty('api_key');
    expect(body.data.providers[0]).not.toHaveProperty('api_key_masked');
    expect(body.data.providers[0].keyMasked).toBe('sk-…ET99');
    expect(body.data.runtime.fleet).toBe(false);
    expect(body.data.runtime.gpu).toBe(false);
    expect(body.data.runtime.cacheSavings).toBe(false);
    expect(body.data.runtime.status).toBe('unconfigured');
    expect(body.data.adapterDetail).toMatch(/does not invent a GPU fleet/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    listResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-ai-providers-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.providers).toEqual([]);

    listResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-ai-providers-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/AI provider inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.providers).toBeUndefined();
  });

  it('omits full keys from staff detail', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    detailResult = { data: leakyRow, error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-ai-providers-inventory',
          providerId: leakyRow.id,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/THISISAFULLPROVIDERSECRET99|SHOULDNEVERAPPEAR|api_key_masked/i);
    expect(body.data.provider.providerLabel).toBe('Tenant chat route');
    expect(body.data.provider.keyMasked).toBe('sk-…ET99');
  });
});
