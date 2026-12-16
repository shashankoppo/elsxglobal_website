/**
 * Persist payment webhook event IDs for idempotent replay protection.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

export async function claimWebhookEvent(
  admin: SupabaseClient,
  input: {
    provider?: string;
    eventId: string;
    eventType?: string;
    paymentId?: string | null;
    razorpayOrderId?: string | null;
    hostingOrderId?: string | null;
    rawBody: string;
  }
): Promise<{ claimed: boolean; duplicate: boolean }> {
  const provider = input.provider || 'razorpay';
  const eventId = String(input.eventId || '').trim();
  if (!eventId) {
    // Razorpay may not always send event id — hash body as fallback key
    const hash = crypto.createHash('sha256').update(input.rawBody).digest('hex');
    return claimWebhookEvent(admin, { ...input, eventId: `body:${hash.slice(0, 40)}` });
  }

  const payloadHash = crypto.createHash('sha256').update(input.rawBody).digest('hex');
  const { error } = await admin.from('payment_webhook_events').insert({
    provider,
    event_id: eventId,
    event_type: input.eventType || null,
    payment_id: input.paymentId || null,
    razorpay_order_id: input.razorpayOrderId || null,
    hosting_order_id: input.hostingOrderId || null,
    payload_hash: payloadHash,
    status: 'processed',
  });

  if (error) {
    // unique violation → already processed
    if (String(error.code) === '23505' || /duplicate|unique/i.test(error.message || '')) {
      return { claimed: false, duplicate: true };
    }
    console.warn('[webhookEvents] insert failed', error.message);
    // Fail open for fulfillment (HMAC already verified) but log
    return { claimed: true, duplicate: false };
  }
  return { claimed: true, duplicate: false };
}
