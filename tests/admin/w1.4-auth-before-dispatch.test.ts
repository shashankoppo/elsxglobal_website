/**
 * W1.4 — unauthorized call to a moved action is rejected (401) and never reaches handlers.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const createUserScopedClient = vi.fn(() => ({ auth: { getUser } }));
const createServiceClient = vi.fn(() => ({ from: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => createUserScopedClient(),
  createServiceClient: () => createServiceClient(),
}));

const dispatchSpy = vi.fn(async (_action: string, _ctx: unknown) => null);
vi.mock('@/lib/admin/actions/dispatch', async () => {
  const actual = await vi.importActual<typeof import('@/lib/admin/actions/dispatch')>(
    '@/lib/admin/actions/dispatch'
  );
  return {
    ...actual,
    dispatchSlicedAdminAction: (action: string, ctx: unknown) => dispatchSpy(action, ctx),
  };
});

describe('W1.4 unauthorized moved action', () => {
  beforeEach(() => {
    getUser.mockReset();
    dispatchSpy.mockReset();
    dispatchSpy.mockResolvedValue(null);
  });

  it('rejects get-leads with 401 and does not dispatch when unauthenticated', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new Request('http://localhost/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'get-leads' }),
      })
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/Unauthorized/i);
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});
