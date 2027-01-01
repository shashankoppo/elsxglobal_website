/**
 * Shared failed-payment collection. Creates a Razorpay payment link and
 * returns the short URL. Used by the billing desk and automation.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { inrToPaise } from '@/lib/billing/paymentAmount';
import { findOpenCollectionLink, persistCollectionLink } from '@/lib/billing/collectionLinks';
import { publishedSiteOrigin } from '@/lib/platform/publicSite';

export async function createFailedPaymentCollectionLink(
  admin: SupabaseClient,
  orderId: string
): Promise<{ ok: boolean; shortUrl?: string; error?: string; paymentLinkId?: string }> {
  const { data: order } = await admin
    .from('hosting_orders')
    .select('id, user_id, user_email, total, currency, plan_name, status, payment_status')
    .eq('id', orderId)
    .maybeSingle();
  if (!order) return { ok: false, error: 'Order not found' };

  const existing = await findOpenCollectionLink(admin, { orderId });
  if (existing?.short_url) {
    return {
      ok: true,
      shortUrl: String(existing.short_url),
      paymentLinkId: existing.razorpay_payment_link_id ? String(existing.razorpay_payment_link_id) : undefined,
    };
  }

  const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(settings || null);
  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return { ok: false, error: 'Razorpay is not configured' };
  }
  const amountPaise = inrToPaise(order.total);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return { ok: false, error: 'Order amount is missing' };
  }
  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const site = publishedSiteOrigin();
  const referenceId = `fail-${String(order.id).replace(/-/g, '').slice(0, 12)}`;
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
      reference_id: referenceId,
      customer: order.user_email ? { email: order.user_email } : undefined,
      notify: { email: Boolean(order.user_email), sms: false },
      callback_url: `${site}/portal/billing/return?payment=returned&order=${encodeURIComponent(String(order.id))}`,
      callback_method: 'get',
      notes: { order_id: order.id, kind: 'failed_payment_retry', reference_id: referenceId },
    }),
  });
  const linkJson = (await linkRes.json().catch(() => ({}))) as { short_url?: string; id?: string };
  if (!linkRes.ok || !linkJson.short_url || !linkJson.id) {
    return { ok: false, error: 'Payment link could not be created' };
  }
  if (order.user_id) {
    await persistCollectionLink(admin, {
      userId: String(order.user_id),
      orderId: String(order.id),
      amountPaise,
      razorpayPaymentLinkId: linkJson.id,
      shortUrl: linkJson.short_url,
      referenceId,
      kind: 'failed_payment_retry',
    });
  }
  return { ok: true, shortUrl: linkJson.short_url, paymentLinkId: linkJson.id };
}
