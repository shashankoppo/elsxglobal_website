/**
 * Shared failed-payment collection. Creates a Razorpay payment link and
 * returns the short URL. Used by the billing desk and automation.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRazorpayCredentials } from '@/lib/billing/paymentSettings';

export async function createFailedPaymentCollectionLink(
  admin: SupabaseClient,
  orderId: string
): Promise<{ ok: boolean; shortUrl?: string; error?: string; paymentLinkId?: string }> {
  const { data: order } = await admin
    .from('hosting_orders')
    .select('id, user_id, user_email, total, amount_paise, currency, plan_name, status, payment_status')
    .eq('id', orderId)
    .maybeSingle();
  if (!order) return { ok: false, error: 'Order not found' };
  const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(settings || null);
  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return { ok: false, error: 'Razorpay is not configured' };
  }
  const amountPaise =
    Number(order.amount_paise) ||
    (Number(order.total) > 0 ? Math.round(Number(order.total) * (Number(order.total) < 1000 ? 100 : 1)) : 0);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    return { ok: false, error: 'Order amount is missing' };
  }
  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com';
  const linkRes = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: order.currency || 'INR',
      description: `VaultHost order ${String(order.plan_name || order.id).slice(0, 80)}`,
      customer: order.user_email ? { email: order.user_email } : undefined,
      notify: { email: Boolean(order.user_email), sms: false },
      callback_url: `${site}/portal/billing`,
      callback_method: 'get',
      notes: { order_id: order.id, kind: 'failed_payment_retry' },
    }),
  });
  const linkJson = (await linkRes.json().catch(() => ({}))) as { short_url?: string; id?: string };
  if (!linkRes.ok || !linkJson.short_url) {
    return { ok: false, error: 'Payment link could not be created' };
  }
  return { ok: true, shortUrl: linkJson.short_url, paymentLinkId: linkJson.id };
}
