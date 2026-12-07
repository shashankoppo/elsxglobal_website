/**
 * Razorpay payment refund helper (server-only).
 * Amounts are in PAISE. Idempotent when refund_id already stored on the order.
 *
 * Public policy: VaultHost orders are non-refundable. This helper exists only for
 * exceptional internal ops (chargebacks / founder-approved goodwill), never as a
 * customer-facing entitlement.
 */

export type RazorpayRefundResult =
  | { ok: true; refundId: string; skipped?: boolean }
  | { ok: false; error: string };

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId =
    process.env.RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret || keyId.includes('placeholder') || keySecret.includes('placeholder')) {
    return null;
  }
  return { keyId, keySecret };
}

export async function createRazorpayRefund(opts: {
  paymentId: string;
  amountPaise?: number | null;
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResult> {
  const creds = getRazorpayCredentials();
  if (!creds) {
    return { ok: false, error: 'Razorpay credentials are not configured' };
  }
  if (!opts.paymentId || !opts.paymentId.startsWith('pay_')) {
    return { ok: false, error: 'Invalid Razorpay payment id' };
  }

  try {
    const RazorpayModule = (await import('razorpay')).default;
    const rzp = new RazorpayModule({
      key_id: creds.keyId,
      key_secret: creds.keySecret,
    });

    const payload: Record<string, unknown> = {
      notes: opts.notes || {},
    };
    if (opts.amountPaise && opts.amountPaise > 0) {
      payload.amount = Math.round(opts.amountPaise);
    }

    const refund = await (rzp.payments as { refund: (id: string, p: Record<string, unknown>) => Promise<{ id: string }> }).refund(
      opts.paymentId,
      payload
    );

    if (!refund?.id) {
      return { ok: false, error: 'Razorpay refund returned no id' };
    }
    return { ok: true, refundId: refund.id };
  } catch (err: unknown) {
    const message =
      err && typeof err === 'object' && 'error' in err
        ? String((err as { error?: { description?: string } }).error?.description || err)
        : err instanceof Error
          ? err.message
          : 'Razorpay refund failed';
    return { ok: false, error: message };
  }
}
