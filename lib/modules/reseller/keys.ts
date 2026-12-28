/**
 * Reseller-scoped API keys with scopes and spend caps.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export type ResellerKeyKind = 'read' | 'provision' | 'billing';

export const KIND_SCOPES: Record<ResellerKeyKind, string[]> = {
  read: ['reseller:read', 'reseller.read'],
  provision: ['reseller:read', 'reseller:write', 'reseller.read', 'reseller.customer.invite', 'reseller.order.create'],
  billing: ['reseller:read', 'reseller:write', 'reseller.read', 'reseller.order.create', 'reseller.report.export'],
};

export interface ResellerApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  key_kind: string | null;
  scopes: string[] | null;
  max_order_paise: number | null;
  daily_spend_cap_paise: number | null;
  daily_spend_used_paise: number | null;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
}

export async function listResellerKeys(
  admin: SupabaseClient,
  resellerId: string
): Promise<ResellerApiKeyRow[]> {
  const { data } = await admin
    .from('api_keys')
    .select(
      'id, name, key_prefix, key_kind, scopes, max_order_paise, daily_spend_cap_paise, daily_spend_used_paise, is_active, created_at, last_used_at'
    )
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data || []) as ResellerApiKeyRow[];
}

export async function mintResellerKey(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    userId: string;
    name: string;
    kind: ResellerKeyKind;
    maxOrderPaise?: number | null;
    dailySpendCapPaise?: number | null;
  }
): Promise<{ id: string; apiKey: string; prefix: string; scopes: string[] }> {
  const name = opts.name.trim().slice(0, 80);
  if (name.length < 2) throw new DomainError('validation', 'Key name is required');
  if (!KIND_SCOPES[opts.kind]) throw new DomainError('validation', 'Invalid key kind');

  const { getLicenseForHolder } = await import('@/lib/licensing/store');
  const { resellerPanelTier } = await import('@/lib/licensing/tiers');
  const loaded = await getLicenseForHolder(admin, {
    productId: 'reseller_panel',
    holderType: 'reseller',
    holderId: opts.resellerId,
  }).catch(() => ({ license: null as { tier?: string } | null }));
  const maxApiKeys = resellerPanelTier(String(loaded.license?.tier || 'starter')).maxApiKeys;
  const { count } = await admin
    .from('api_keys')
    .select('id', { count: 'exact', head: true })
    .eq('reseller_id', opts.resellerId)
    .eq('is_active', true);
  if ((count || 0) >= maxApiKeys) {
    throw new DomainError('forbidden', `This panel license allows ${maxApiKeys} active API keys`, 403);
  }

  const raw = `vh_rs_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = crypto.createHash('sha256').update(raw).digest('hex');
  const prefix = raw.slice(0, 12);
  const scopes = KIND_SCOPES[opts.kind];
  const id = crypto.randomUUID();

  const { error } = await admin.from('api_keys').insert({
    id,
    user_id: opts.userId,
    reseller_id: opts.resellerId,
    name,
    key_hash: keyHash,
    key_prefix: prefix,
    key_kind: 'reseller',
    scopes,
    max_order_paise: opts.maxOrderPaise ?? null,
    daily_spend_cap_paise: opts.dailySpendCapPaise ?? null,
    daily_spend_used_paise: 0,
    daily_spend_reset_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
    is_active: true,
    created_at: new Date().toISOString(),
  });

  if (error) throw new DomainError('validation', 'Could not create API key', 503);
  return { id, apiKey: raw, prefix, scopes };
}

export async function revokeResellerKey(
  admin: SupabaseClient,
  opts: { resellerId: string; keyId: string }
): Promise<void> {
  const { data, error } = await admin
    .from('api_keys')
    .update({ is_active: false })
    .eq('id', opts.keyId)
    .eq('reseller_id', opts.resellerId)
    .select('id')
    .maybeSingle();
  if (error || !data) throw new DomainError('not_found', 'API key not found', 404);
}
