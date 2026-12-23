import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));
const createServiceClient = vi.fn(() => ({ from: vi.fn() }));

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

describe('admin onion fulfillment auth', () => {
  beforeEach(() => {
    getUser.mockReset();
    createServiceClient.mockClear();
  });

  it('rejects unauthenticated list and fulfill with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');

    const list = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'list-onion-requests' }),
      }),
    );
    expect(list.status).toBe(401);

    const fulfill = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'fulfill-onion-request',
          id: '11111111-1111-4111-8111-111111111111',
          status: 'provisioning',
        }),
      }),
    );
    expect(fulfill.status).toBe(401);

    const resend = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'resend-onion-mail',
          id: '11111111-1111-4111-8111-111111111111',
        }),
      }),
    );
    expect(resend.status).toBe(401);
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
        body: JSON.stringify({
          action: 'fulfill-onion-request',
          id: '11111111-1111-4111-8111-111111111111',
          onionHostname: 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion',
          status: 'active',
        }),
      }),
    );
    expect(res.status).toBe(403);

    const resend = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'resend-onion-mail',
          id: '11111111-1111-4111-8111-111111111111',
        }),
      }),
    );
    expect(resend.status).toBe(403);
  });
});
