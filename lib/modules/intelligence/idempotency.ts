/**
 * 24h Idempotency-Key cache for mutating reseller/MCP calls (ADR-004 + plan v1.2).
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError, IdempotencyConflictError, IdempotencyRequiredError } from '@/lib/modules/errors';

export function requireIdempotencyKey(headerValue: string | null): string {
  const key = (headerValue || '').trim();
  if (!key || key.length < 8 || key.length > 128) {
    throw new IdempotencyRequiredError();
  }
  return key;
}

export function hashPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload ?? {})).digest('hex');
}

export function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function beginIdempotent(
  admin: SupabaseClient,
  opts: { scope: string; rawKey: string; payload: unknown }
): Promise<{ hit: true; status: number; body: unknown } | { hit: false; keyHash: string; requestHash: string }> {
  const keyHash = hashKey(opts.rawKey);
  const requestHash = hashPayload(opts.payload);
  const { data: existing, error: readError } = await admin
    .from('idempotency_keys')
    .select('request_hash, response_status, response_body, expires_at')
    .eq('scope', opts.scope)
    .eq('key_hash', keyHash)
    .maybeSingle();
  if (readError) {
    throw new DomainError('unavailable', 'Idempotency store is unavailable', 503);
  }

  if (existing) {
    if (existing.expires_at && new Date(existing.expires_at).getTime() < Date.now()) {
      await admin.from('idempotency_keys').delete().eq('scope', opts.scope).eq('key_hash', keyHash);
    } else if (existing.request_hash && existing.request_hash !== requestHash) {
      throw new IdempotencyConflictError();
    } else if (existing.response_status != null) {
      return { hit: true, status: existing.response_status, body: existing.response_body };
    }
  }

  const { error: writeError } = await admin.from('idempotency_keys').upsert(
    {
      scope: opts.scope,
      key_hash: keyHash,
      request_hash: requestHash,
      expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
    },
    { onConflict: 'scope,key_hash' }
  );
  if (writeError) {
    throw new DomainError('unavailable', 'Idempotency store is unavailable', 503);
  }

  return { hit: false, keyHash, requestHash };
}

export async function finishIdempotent(
  admin: SupabaseClient,
  opts: { scope: string; keyHash: string; status: number; body: unknown }
): Promise<void> {
  await admin
    .from('idempotency_keys')
    .update({
      response_status: opts.status,
      response_body: opts.body as object,
    })
    .eq('scope', opts.scope)
    .eq('key_hash', opts.keyHash);
}
