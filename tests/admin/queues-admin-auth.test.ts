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

let queueListResult: QueryResult = { data: [], error: null };
let queueDetailResult: QueryResult = { data: null, error: null };
let messageListResult: QueryResult = { data: [], error: null };

const createServiceClient = vi.fn(() => ({
  from: vi.fn((table: string) => {
    if (table === 'cloud_queue_messages') {
      const q = queryChain(messageListResult);
      q.limit = vi.fn(async () => messageListResult);
      return q;
    }
    const q = queryChain(queueListResult);
    q.maybeSingle = vi.fn(async () => queueDetailResult);
    q.limit = vi.fn(async () => queueListResult);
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

vi.mock('@/lib/admin/queuesDesk', async () => {
  const actual = await vi.importActual<typeof import('@/lib/admin/queuesDesk')>('@/lib/admin/queuesDesk');
  return {
    ...actual,
    probeQueueBroker: async () => ({ configured: false, reachable: false, loopback: false }),
  };
});

const staffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ops@example.com',
  app_metadata: { role: 'ops_admin' },
  user_metadata: { role: 'customer' },
};

const leakyQueue = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: '22222222-2222-4222-8222-222222222222',
  tenant_id: '22222222-2222-4222-8222-222222222222',
  name: 'invoice-jobs',
  vhost: '/',
  durable: true,
  max_length: 50000,
  dlx_name: 'invoice-dlq',
  rabbitmq_queue_name: 'vh.invoice-jobs',
  status: 'active',
  created_at: '2026-12-01T00:00:00.000Z',
  password: 'queue-secret',
};

const leakyMessage = {
  id: '44444444-4444-4444-8444-444444444444',
  queue_id: leakyQueue.id,
  user_id: leakyQueue.user_id,
  body: 'sk_live_customer_secret_value',
  payload: { card: '4111111111111111' },
  created_at: '2026-12-02T00:00:00.000Z',
};

describe('admin queues inventory auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    getUserById.mockReset();
    createServiceClient.mockClear();
    queueListResult = { data: [], error: null };
    queueDetailResult = { data: null, error: null };
    messageListResult = { data: [], error: null };
    getUserById.mockResolvedValue({ data: { user: { email: 'owner@example.com' } } });
  });

  it('rejects unauthenticated list with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-queues-inventory' }),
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
        body: JSON.stringify({ action: 'list-queues-inventory' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('lets staff list inventory without dumping payloads or inventing a broker fleet', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    queueListResult = { data: [leakyQueue], error: null };
    messageListResult = { data: [leakyMessage], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-queues-inventory' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = JSON.stringify(body);
    expect(payload).toMatch(/invoice-jobs/);
    expect(payload).toMatch(/invoice-dlq/);
    expect(payload).toMatch(/owner@example.com/);
    expect(payload).not.toMatch(/sk_live_customer_secret_value|4111111111111111|queue-secret/i);
    expect(body.data.queues).toHaveLength(1);
    expect(body.data.queues[0].name).toBe('invoice-jobs');
    expect(body.data.queues[0].maxLength).toBe(50000);
    expect(body.data.queues[0].deadLetterQueue).toBe('invoice-dlq');
    expect(body.data.queues[0]).not.toHaveProperty('body');
    expect(body.data.queues[0]).not.toHaveProperty('payload');
    expect(body.data.queues[0].exactlyOnce).toBeNull();
    expect(body.data.broker.fleet).toBe(false);
    expect(body.data.broker.exactlyOnce).toBe(false);
    expect(body.data.adapterDetail).toMatch(/live queue fleet|exactly-once/);
  });

  it('returns an empty catalog separately from a failed load', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    queueListResult = { data: [], error: null };
    const { POST } = await import('@/app/api/admin/route');
    const empty = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-queues-inventory' }),
      }),
    );
    expect(empty.status).toBe(200);
    const emptyBody = await empty.json();
    expect(emptyBody.data.queues).toEqual([]);
    expect(emptyBody.data.adapterDetail).toMatch(/does not invent exactly-once delivery/);

    queueListResult = { data: null, error: { message: 'relation does not exist', code: '42P01' } };
    const failed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-queues-inventory' }),
      }),
    );
    expect(failed.status).toBe(503);
    const failedBody = await failed.json();
    expect(JSON.stringify(failedBody)).toMatch(/Queues inventory could not be loaded/);
    expect(JSON.stringify(failedBody)).not.toMatch(/relation does not exist|42P01/);
    expect(failedBody.data?.queues).toBeUndefined();
  });

  it('shows stored message metadata on detail without payloads', async () => {
    getUser.mockResolvedValue({ data: { user: staffUser }, error: null });
    queueDetailResult = { data: leakyQueue, error: null };
    messageListResult = { data: [leakyMessage], error: null };
    const { POST } = await import('@/app/api/admin/route');

    const listed = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-queues-inventory',
          queueId: leakyQueue.id,
        }),
      }),
    );
    expect(listed.status).toBe(200);
    const listedBody = await listed.json();
    expect(JSON.stringify(listedBody)).not.toMatch(/sk_live_customer_secret_value|4111111111111111|queue-secret/i);
    expect(listedBody.data.queue.name).toBe('invoice-jobs');
    expect(listedBody.data.messages[0].id).toBe(leakyMessage.id);
    expect(listedBody.data.messages[0]).not.toHaveProperty('body');
    expect(listedBody.data.messages[0]).not.toHaveProperty('payload');
    expect(listedBody.data.broker.exactlyOnce).toBe(false);
  });
});
