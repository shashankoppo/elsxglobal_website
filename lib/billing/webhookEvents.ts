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
        .select('status, created_at')
        .eq('provider', provider)
        .eq('event_id', eventId)
        .maybeSingle();
      if (String(data?.status || '') === 'processed') {
        return { claimed: false, duplicate: true, eventId };
      }
      const createdAt = data?.created_at ? new Date(String(data.created_at)).getTime() : 0;
      const failed = String(data?.status || '') === 'failed';
      const stale = failed || !createdAt || Date.now() - createdAt >= 120_000;
      if (!stale) {
        return { claimed: false, duplicate: false, failed: true, eventId };
      }
      const cutoff = new Date(Date.now() - 120_000).toISOString();
      const takenAt = new Date().toISOString();
      let takeQuery = admin
        .from('payment_webhook_events')
        .update({ created_at: takenAt, status: 'processing' })
        .eq('provider', provider)
        .eq('event_id', eventId)
        .in('status', failed ? ['failed'] : ['processing']);
      if (!failed) {
        takeQuery = createdAt ? takeQuery.lte('created_at', cutoff) : takeQuery.is('created_at', null);
      }
      const { data: taken } = await takeQuery.select('event_id').maybeSingle();
      if (taken?.event_id) {
        return { claimed: true, duplicate: false, retry: true, eventId };
      }
      return { claimed: false, duplicate: false, failed: true, eventId };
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
