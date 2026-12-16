/**
 * CDN control plane — stores policy intent.
 * Push to a live CDN adapter happens only when connector status=real; until then status stays draft/provisioning for staff.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { CdnPolicyInput } from '@/lib/edge/types';
import { getConnector } from '@/lib/modules/connectors';

export async function createCdnPolicy(admin: SupabaseClient, input: CdnPolicyInput) {
  const connector = getConnector('edge-cdn');
  const providerLive = connector?.status === 'real';
  const row = {
    user_id: input.userId,
    org_id: input.orgId || null,
    name: input.name.trim(),
    domain: input.domain || null,
    origin_url: input.originUrl || null,
    cache_ttl_seconds: Math.max(60, Math.min(Number(input.cacheTtlSeconds || 3600), 86400)),
    status: providerLive ? 'provisioning' : 'draft',
    provider: providerLive ? 'edge-cdn' : 'manual',
    metadata: {
      honesty: providerLive
        ? 'Queued for edge adapter'
        : 'Policy stored. No live CDN push until edge-cdn connector is real.',
    },
  };
  const { data, error } = await admin.from('edge_cdn_policies').insert(row).select('*').single();
  if (error || !data) throw new Error(error?.message || 'CDN policy create failed');
  return data;
}

export async function listCdnPolicies(admin: SupabaseClient, userId: string) {
  const { data } = await admin
    .from('edge_cdn_policies')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  return data || [];
}
