import { beforeEach, describe, expect, it, vi } from 'vitest';

const notifyUser = vi.fn();
const emitMailEvent = vi.fn();

vi.mock('@/lib/notifications', () => ({
  notifyUser: (...args: unknown[]) => notifyUser(...args),
}));

vi.mock('@/lib/mail', () => ({
  emitMailEvent: (...args: unknown[]) => emitMailEvent(...args),
}));

const V3 = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion';

describe('onion mail resend', () => {
  beforeEach(() => {
    notifyUser.mockReset();
    emitMailEvent.mockReset();
  });

  it('retries mail only and reports unavailable when SMTP is unset', async () => {
    emitMailEvent.mockResolvedValue({
      sent: false,
      skipped: true,
      error: 'Mail transport not configured',
    });
    const { resendOnionCustomerMail } = await import('@/lib/onion/notify');
    const result = await resendOnionCustomerMail({
      to: 'owner@example.com',
      requestId: '11111111-1111-4111-8111-111111111111',
      requestName: 'Portal ingress',
      notice: {
        kind: 'hostname_recorded',
        title: 'Onion hostname recorded',
        message: `Portal ingress: staff recorded ${V3} on this onion hosting request.`,
        href: '/portal/cloud/onion/?id=11111111-1111-4111-8111-111111111111',
        severity: 'success',
        hostname: V3,
        mail: true,
      },
    });
    expect(notifyUser).not.toHaveBeenCalled();
    expect(emitMailEvent).toHaveBeenCalledWith(
      'onion_request_update',
      expect.objectContaining({
        to: 'owner@example.com',
        hostname: V3,
      }),
    );
    expect(result.mailed).toBe(false);
    expect(result.mail).toBe('unavailable');
    expect(result.mail).not.toBe('sent');
  });

  it('reports sent only after the mail helper actually sends', async () => {
    emitMailEvent.mockResolvedValue({ sent: true });
    const { resendOnionCustomerMail } = await import('@/lib/onion/notify');
    const result = await resendOnionCustomerMail({
      to: 'owner@example.com',
      requestId: '11111111-1111-4111-8111-111111111111',
      requestName: 'Portal ingress',
      notice: {
        kind: 'status_failed',
        title: 'Onion request failed',
        message: 'Portal ingress: staff marked this onion hosting request failed.',
        href: '/portal/cloud/onion/?id=11111111-1111-4111-8111-111111111111',
        severity: 'error',
        hostname: V3,
        mail: true,
      },
    });
    expect(notifyUser).not.toHaveBeenCalled();
    expect(result.mailed).toBe(true);
    expect(result.mail).toBe('sent');
  });
});
