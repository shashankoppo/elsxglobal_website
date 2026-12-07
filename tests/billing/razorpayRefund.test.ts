import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

describe('createRazorpayRefund', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
    // Avoid hanging on unreachable Supabase/PG during unit tests
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SERVICE_ROLE_KEY;
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.POSTGRES_PASSWORD;
    delete process.env.SUPABASE_DB_URL;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('fails when credentials are missing', async () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    const { createRazorpayRefund } = await import('@/lib/billing/razorpayRefund');
    const res = await createRazorpayRefund({ paymentId: 'pay_test' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/credentials/i);
  });

  it('rejects invalid payment ids', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'secret_test';
    const { createRazorpayRefund } = await import('@/lib/billing/razorpayRefund');
    const res = await createRazorpayRefund({ paymentId: 'not_a_payment' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/invalid/i);
  });
});
