/**
 * Partner webhooks — HMAC-SHA256 signed deliveries. Secrets shown once at create.
 * Plaintext sealed with AES-GCM keyed from JWT_SECRET for later signing.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export const RESELLER_WEBHOOK_EVENTS = [
  'order.created',
  'order.paid',
  'payout.recorded',
  'customer.linked',
] as const;

export type ResellerWebhookEvent = (typeof RESELLER_WEBHOOK_EVENTS)[number];

function signBody(secret: string, body: string, timestamp: string): string {
  const base = `${timestamp}.${body}`;
  return crypto.createHmac('sha256', secret).update(base).digest('hex');
}

function sealSecret(secret: string): string {
  const key = crypto.createHash('sha256').update(process.env.JWT_SECRET || 'dev').digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function openSecret(sealed: string): string | null {
  try {
    if (!sealed.startsWith('v1:')) return null;
    const parts = sealed.split(':');
    if (parts.length !== 4) return null;
    const [, ivHex, tagHex, encHex] = parts;
    const key = crypto.createHash('sha256').update(process.env.JWT_SECRET || 'dev').digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}

export async function createWebhookEndpoint(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    url: string;
    description?: string;
    events?: string[];
  }
): Promise<{ id: string; secret: string; secretPrefix: string }> {
  const url = opts.url.trim();
  if (!/^https:\/\//i.test(url)) {
    throw new DomainError('validation', 'Webhook URL must be https://', 400);
  }
  const events = (opts.events || [...RESELLER_WEBHOOK_EVENTS]).filter((e) =>
    (RESELLER_WEBHOOK_EVENTS as readonly string[]).includes(e)
  );
  if (!events.length) throw new DomainError('validation', 'Select at least one event', 400);

  const secret = `rwh_${crypto.randomBytes(24).toString('hex')}`;
  const secretHash = crypto.createHash('sha256').update(secret).digest('hex');
  const secretPrefix = secret.slice(0, 10);
  const secretCipher = sealSecret(secret);

  const row = {
    reseller_id: opts.resellerId,
    url,
    description: (opts.description || '').slice(0, 200) || null,
    secret_hash: secretHash,
    secret_prefix: secretPrefix,
    secret_cipher: secretCipher,
    events,
    is_active: true,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin.from('reseller_webhook_endpoints').insert(row).select('id').single();

  if (error || !data) {
    if (error?.message && /secret_cipher/i.test(error.message)) {
      const { secret_cipher: _drop, ...without } = row;
      const retry = await admin.from('reseller_webhook_endpoints').insert(without).select('id').single();
      if (retry.error || !retry.data) {
        throw new DomainError('validation', 'Could not create webhook endpoint', 503);
      }
      return { id: retry.data.id, secret, secretPrefix };
    }
    throw new DomainError('validation', 'Could not create webhook endpoint', 503);
  }
  return { id: data.id, secret, secretPrefix };
}

export async function listWebhookEndpoints(admin: SupabaseClient, resellerId: string) {
  const { data } = await admin
    .from('reseller_webhook_endpoints')
    .select('id, url, description, secret_prefix, events, is_active, created_at, updated_at')
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false });
  return data || [];
}

export async function listWebhookDeliveries(admin: SupabaseClient, resellerId: string, limit = 30) {
  const { data } = await admin
    .from('reseller_webhook_deliveries')
    .select('id, endpoint_id, event_type, response_status, success, attempt, created_at')
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return data || [];
}

export async function revokeWebhookEndpoint(
  admin: SupabaseClient,
  opts: { resellerId: string; endpointId: string }
): Promise<void> {
  const { error } = await admin
    .from('reseller_webhook_endpoints')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', opts.endpointId)
    .eq('reseller_id', opts.resellerId);
  if (error) throw new DomainError('validation', 'Could not revoke webhook', 503);
}

export async function dispatchResellerWebhook(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    event: ResellerWebhookEvent;
    data: Record<string, unknown>;
  }
): Promise<void> {
  const { data: endpoints } = await admin
    .from('reseller_webhook_endpoints')
    .select('id, url, events, secret_cipher, is_active')
    .eq('reseller_id', opts.resellerId)
    .eq('is_active', true);

  const payload = {
    id: crypto.randomUUID(),
    type: opts.event,
    created_at: new Date().toISOString(),
    data: opts.data,
  };
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));

  for (const ep of endpoints || []) {
    const events: string[] = Array.isArray(ep.events) ? ep.events : [];
    if (!events.includes(opts.event)) continue;
    const secret = ep.secret_cipher ? openSecret(String(ep.secret_cipher)) : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'VaultHost-PartnerWebhook/1.0',
      'X-VaultHost-Event': opts.event,
      'X-VaultHost-Timestamp': timestamp,
      'X-VaultHost-Delivery': payload.id,
    };
    if (secret) {
      headers['X-VaultHost-Signature'] = `sha256=${signBody(secret, body, timestamp)}`;
    }

    let responseStatus: number | null = null;
    let responseBody = '';
    let success = false;
    try {
      const res = await fetch(String(ep.url), {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      });
      responseStatus = res.status;
      responseBody = (await res.text()).slice(0, 500);
      success = res.ok;
    } catch (e) {
      responseBody = e instanceof Error ? e.message.slice(0, 500) : 'delivery-failed';
    }

    await admin.from('reseller_webhook_deliveries').insert({
      reseller_id: opts.resellerId,
      endpoint_id: ep.id,
      event_type: opts.event,
      payload,
      response_status: responseStatus,
      response_body: responseBody,
      attempt: 1,
      success,
    });
  }
}
