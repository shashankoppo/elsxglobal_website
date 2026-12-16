/**
 * WAF control plane — policy metadata + optional mirror into cloud_security_rules for portal visibility.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { WafPolicyInput } from '@/lib/edge/types';
import { getConnector } from '@/lib/modules/connectors';

export async function createWafPolicy(admin: SupabaseClient, input: WafPolicyInput) {
  const connector = getConnector('edge-waf');
  const providerLive = connector?.status === 'real';
  const mode = input.mode === 'block' ? 'block' : 'detect';
  const row = {
    user_id: input.userId,
    org_id: input.orgId || null,
    name: input.name.trim(),
    mode,
    ruleset: input.ruleset || 'owasp_core',
    status: providerLive ? 'provisioning' : 'draft',
    provider: providerLive ? 'edge-waf' : 'manual',
    metadata: {
      honesty: providerLive
        ? 'Queued for WAF adapter'
        : 'Policy stored. nginx rate-limit ≠ managed WAF until edge-waf connector is real.',
    },
  };
  const { data, error } = await admin.from('edge_waf_policies').insert(row).select('*').single();
  if (error || !data) throw new Error(error?.message || 'WAF policy create failed');

  // Best-effort mirror for existing security UI consumers
  try {
    await admin.from('cloud_security_rules').insert({
      user_id: input.userId,
      name: `waf:${row.name}`,
      action: mode === 'block' ? 'block' : 'log',
      priority: 100,
      enabled: true,
      expression: `ruleset=${row.ruleset}`,
      metadata: { source: 'edge_waf_policies', policy_id: data.id },
    });
  } catch {
    /* optional table shape may differ */
  }

  return data;
}

export async function listWafPolicies(admin: SupabaseClient, userId: string) {
  const { data } = await admin
    .from('edge_waf_policies')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  return data || [];
}
