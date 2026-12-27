/**
 * CDN control plane — stores policy intent.
 * Push to a live CDN adapter happens only when connector status=real; until then status stays draft/provisioning for staff.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { CdnPolicyInput } from '@/lib/edge/types';
import { getConnector } from '@/lib/modules/connectors';
import {
  DEFAULT_CACHE_TTL,
  MAX_POLICY_ROWS,
  isUuid,
  sanitizeCacheTtl,
  sanitizeInventoryStatus,
  sanitizeOriginUrl,
  sanitizePolicyDomain,
  sanitizePolicyName,
} from '@/lib/cdn/inventory';

const POLICY_SELECT =
  'id, user_id, name, domain, origin_url, cache_ttl_seconds, status, provider, created_at, updated_at';

export class CdnPolicyError extends Error {
  code: 'BAD_REQUEST' | 'NOT_FOUND' | 'CONFLICT' | 'PERSIST_FAILED';
  constructor(code: CdnPolicyError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That policy name is already recorded.';
  return 'The CDN policy was not saved.';
}

export async function createCdnPolicy(client: SupabaseClient, input: CdnPolicyInput) {
  const name = sanitizePolicyName(input.name);
  if (!name) throw new CdnPolicyError('BAD_REQUEST', 'Policy name must be 2–80 characters.');
  const domain = sanitizePolicyDomain(input.domain);
  if (domain === null) throw new CdnPolicyError('BAD_REQUEST', 'Domain must be a hostname such as cdn.example.com.');
  const originUrl = sanitizeOriginUrl(input.originUrl);
  if (originUrl === null) throw new CdnPolicyError('BAD_REQUEST', 'Origin URL must be an http or https address.');
  const ttl = sanitizeCacheTtl(input.cacheTtlSeconds);
  if (ttl === null) throw new CdnPolicyError('BAD_REQUEST', 'Cache TTL must be a whole number between 60 and 86400.');

  const { data: existing } = await client
    .from('edge_cdn_policies')
    .select('id')
    .eq('user_id', input.userId)
    .eq('name', name)
    .maybeSingle();
  if (existing) throw new CdnPolicyError('CONFLICT', 'That policy name is already on this account.');

  const connector = getConnector('edge-cdn');
  const providerLive = connector?.status === 'real';
  const row = {
    user_id: input.userId,
    org_id: input.orgId || null,
    name,
    domain: domain ?? null,
    origin_url: originUrl ?? null,
    cache_ttl_seconds: ttl ?? DEFAULT_CACHE_TTL,
    status: providerLive ? 'provisioning' : 'draft',
    provider: providerLive ? 'edge-cdn' : 'manual',
    metadata: {
      honesty: providerLive
        ? 'Queued for edge adapter. Connector status is not a live fleet proof.'
        : 'Policy stored. No live CDN push until edge-cdn connector is real.',
    },
  };
  const { data, error } = await client.from('edge_cdn_policies').insert(row).select(POLICY_SELECT).single();
  if (error || !data) throw new CdnPolicyError(error?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(error?.code));
  return data;
}

export async function listCdnPolicies(client: SupabaseClient, userId: string, ownerIds?: string[]) {
  const ids = ownerIds && ownerIds.length ? ownerIds : [userId];
  let query = client.from('edge_cdn_policies').select(POLICY_SELECT);
  query = ids.length === 1 ? query.eq('user_id', ids[0]) : query.in('user_id', ids);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(MAX_POLICY_ROWS);
  if (error) throw new CdnPolicyError('PERSIST_FAILED', 'CDN policies could not be read.');
  return data || [];
}

export async function getCdnPolicy(client: SupabaseClient, userId: string, policyId: string, ownerIds?: string[]) {
  if (!isUuid(policyId)) return null;
  const ids = ownerIds && ownerIds.length ? ownerIds : [userId];
  let query = client.from('edge_cdn_policies').select(POLICY_SELECT).eq('id', policyId);
  query = ids.length === 1 ? query.eq('user_id', ids[0]) : query.in('user_id', ids);
  const { data, error } = await query.maybeSingle();
  if (error) throw new CdnPolicyError('PERSIST_FAILED', 'The CDN policy could not be read.');
  return data;
}

export async function updateCdnPolicy(
  client: SupabaseClient,
  userId: string,
  policyId: string,
  patch: {
    name?: unknown;
    domain?: unknown;
    originUrl?: unknown;
    cacheTtlSeconds?: unknown;
    status?: unknown;
  },
) {
  const existing = await getCdnPolicy(client, userId, policyId);
  if (!existing) throw new CdnPolicyError('NOT_FOUND', 'CDN policy not found.');

  const next: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) {
    const name = sanitizePolicyName(patch.name);
    if (!name) throw new CdnPolicyError('BAD_REQUEST', 'Policy name must be 2–80 characters.');
    if (name !== existing.name) {
      const { data: clash } = await client
        .from('edge_cdn_policies')
        .select('id')
        .eq('user_id', userId)
        .eq('name', name)
        .maybeSingle();
      if (clash) throw new CdnPolicyError('CONFLICT', 'That policy name is already on this account.');
    }
    next.name = name;
  }
  if (patch.domain !== undefined) {
    const domain = sanitizePolicyDomain(patch.domain);
    if (domain === null) throw new CdnPolicyError('BAD_REQUEST', 'Domain must be a hostname such as cdn.example.com.');
    next.domain = domain ?? null;
  }
  if (patch.originUrl !== undefined) {
    const originUrl = sanitizeOriginUrl(patch.originUrl);
    if (originUrl === null) throw new CdnPolicyError('BAD_REQUEST', 'Origin URL must be an http or https address.');
    next.origin_url = originUrl ?? null;
  }
  if (patch.cacheTtlSeconds !== undefined) {
    const ttl = sanitizeCacheTtl(patch.cacheTtlSeconds);
    if (ttl === null || ttl === undefined) {
      throw new CdnPolicyError('BAD_REQUEST', 'Cache TTL must be a whole number between 60 and 86400.');
    }
    next.cache_ttl_seconds = ttl;
  }
  if (patch.status !== undefined) {
    const status = sanitizeInventoryStatus(patch.status);
    if (!status) throw new CdnPolicyError('BAD_REQUEST', 'Status can be draft or disabled on this desk.');
    next.status = status;
  }

  const { data, error } = await client
    .from('edge_cdn_policies')
    .update(next)
    .eq('id', policyId)
    .eq('user_id', userId)
    .select(POLICY_SELECT)
    .maybeSingle();
  if (error || !data) throw new CdnPolicyError(error?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(error?.code));
  return data;
}

export async function deleteCdnPolicy(client: SupabaseClient, userId: string, policyId: string) {
  const existing = await getCdnPolicy(client, userId, policyId);
  if (!existing) throw new CdnPolicyError('NOT_FOUND', 'CDN policy not found.');
  const { error } = await client.from('edge_cdn_policies').delete().eq('id', policyId).eq('user_id', userId);
  if (error) throw new CdnPolicyError('PERSIST_FAILED', 'The CDN policy was not deleted.');
  return existing;
}
