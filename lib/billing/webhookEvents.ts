/**
 * Persist payment webhook event IDs for idempotent replay protection.
 * Events stay `processing` until fulfillment succeeds so a failed delivery can retry.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

export type WebhookClaim = {
  claimed: boolean;
  duplicate: boolean;
  retry?: boolean;
  failed?: boolean;
  eventId: string;
};

function fallbackEventId(rawBody: string): string {
  const hash = crypto.createHash('sha256').update(rawBody).digest('hex');
  return `body:${hash.slice(0, 40)}`;
}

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
): Promise<WebhookClaim> {
  const provider = input.provider || 'razorpay';
  const eventId = String(input.eventId || '').trim() || fallbackEventId(input.rawBody);

  const payloadHash = crypto.createHash('sha256').update(input.rawBody).digest('hex');
  const { error } = await admin.from('payment_webhook_events').insert({
    provider,
    event_id: eventId,
    event_type: input.eventType || null,
    payment_id: input.paymentId || null,
    razorpay_order_id: input.razorpayOrderId || null,
    hosting_order_id: input.hostingOrderId || null,
    payload_hash: payloadHash,
    status: 'processing',
  });

  if (error) {
    if (String(error.code) === '23505' || /duplicate|unique/i.test(error.message || '')) {
      const { data } = await admin
        .from('payment_webhook_events')
        .select('status')
        .eq('provider', provider)
        .eq('event_id', eventId)
        .maybeSingle();
      if (String(data?.status || '') === 'processed') {
        return { claimed: false, duplicate: true, eventId };
      }
      return { claimed: true, duplicate: false, retry: true, eventId };
    }
    console.warn('[webhookEvents] insert failed', error.message);
    return { claimed: false, duplicate: false, failed: true, eventId };
  }
  return { claimed: true, duplicate: false, eventId };
}

export async function finishWebhookEvent(
  admin: SupabaseClient,
  provider: string,
  eventId: string,
  status: 'processed' | 'failed' = 'processed',
): Promise<void> {
  if (!eventId) return;
  await admin
    .from('payment_webhook_events')
    .update({ status })
    .eq('provider', provider)
    .eq('event_id', eventId);
}
