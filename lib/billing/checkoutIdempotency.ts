/**
 * Checkout Idempotency-Key store. Same key + same body returns the original order.
 * Same key + different body is a conflict. Missing key fails closed.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export function normalizeIdempotencyKey(raw: string | null | undefined): string | null {
  const key = String(raw || '').trim();
  if (key.length < 8 || key.length > 128) return null;
  return key;
}

export function hashCheckoutBody(body: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');
}

export type IdempotencyHit =
  | { kind: 'miss' }
  | { kind: 'replay'; orderId: string; response: Record<string, unknown> }
  | { kind: 'conflict' }
  | { kind: 'unavailable' };

const PENDING_ORDER_ID = '00000000-0000-0000-0000-000000000000';

export async function lookupCheckoutIdempotency(
  admin: SupabaseClient,
  userId: string,
  key: string,
  requestHash: string
): Promise<IdempotencyHit> {
  const { data, error } = await admin
    .from('checkout_idempotency')
    .select('order_id, request_hash, response')
    .eq('user_id', userId)
    .eq('idempotency_key', key)
    .maybeSingle();
  if (error) return { kind: 'unavailable' };
  if (!data) return { kind: 'miss' };
  if (String(data.request_hash) !== requestHash) return { kind: 'conflict' };
  if (String(data.order_id) === PENDING_ORDER_ID) return { kind: 'unavailable' };
  return {
    kind: 'replay',
    orderId: String(data.order_id),
    response: (data.response || { id: data.order_id }) as Record<string, unknown>,
  };
}

export async function releaseCheckoutIdempotency(
  admin: SupabaseClient,
  userId: string,
  key: string
): Promise<void> {
  await admin
    .from('checkout_idempotency')
    .delete()
    .eq('user_id', userId)
    .eq('idempotency_key', key)
    .eq('order_id', PENDING_ORDER_ID);
}

export async function claimCheckoutIdempotency(
  admin: SupabaseClient,
  userId: string,
  key: string,
  requestHash: string
): Promise<IdempotencyHit> {
  const existing = await lookupCheckoutIdempotency(admin, userId, key, requestHash);
  if (existing.kind !== 'miss') return existing;
  const { error } = await admin.from('checkout_idempotency').insert({
    user_id: userId,
    idempotency_key: key,
    request_hash: requestHash,
    order_id: PENDING_ORDER_ID,
    response: { pending: true },
  });
  if (!error) return { kind: 'miss' };
  if (String(error.code) === '23505' || /duplicate|unique/i.test(error.message || '')) {
    return lookupCheckoutIdempotency(admin, userId, key, requestHash);
  }
  return { kind: 'unavailable' };
}

export async function storeCheckoutIdempotency(
  admin: SupabaseClient,
  input: {
    userId: string;
    key: string;
    requestHash: string;
    orderId: string;
    response: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await admin.from('checkout_idempotency').upsert(
    {
      user_id: input.userId,
      idempotency_key: input.key,
      request_hash: input.requestHash,
      order_id: input.orderId,
      response: input.response,
    },
    { onConflict: 'user_id,idempotency_key' }
  );
  if (error) {
    throw new Error('checkout idempotency store failed');
  }
}
