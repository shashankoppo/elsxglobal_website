/**
 * WAF control plane — policy metadata inventory.
 * New policies are stored active so /c/ and /w/ inspect them. The edge-waf connector is not a managed fleet.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { WafPolicyInput } from '@/lib/edge/types';
import { getConnector } from '@/lib/modules/connectors';
import {
  MAX_POLICY_ROWS,
  isUuid,
  sanitizeInventoryStatus,
  sanitizeMode,
  sanitizePolicyName,
  sanitizeRuleset,
  sanitizeTargetDomain,
} from '@/lib/waf/inventory';
import {
  customRulesFromMetadata,
  removeCustomRule,
  upsertCustomRule,
  type WafCustomRule,
} from '@/lib/waf/customRules';

const POLICY_SELECT =
  'id, user_id, name, mode, ruleset, target_domain, status, provider, metadata, created_at, updated_at';
const POLICY_SELECT_FALLBACK = 'id, user_id, name, mode, ruleset, status, provider, metadata, created_at, updated_at';

export class WafPolicyError extends Error {
  code: 'BAD_REQUEST' | 'NOT_FOUND' | 'CONFLICT' | 'PERSIST_FAILED';
  constructor(code: WafPolicyError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That policy name is already recorded.';
  if (code === '42703') return 'WAF policy storage is missing a required column. Contact support.';
  return 'The WAF policy was not saved.';
}

function missingColumn(code?: string) {
  return code === '42703' || code === 'PGRST204';
}

function honestyMeta(providerLive: boolean, targetDomain: string | null) {
  return {
    honesty: providerLive
      ? 'Queued for WAF adapter. Connector status is not a managed fleet. Active policies inspect /c/ and /w/ on this deployment.'
      : 'Active policies inspect public /c/ and /w/ requests on this deployment. This is not a managed WAF fleet.',
    target_domain: targetDomain,
  };
}

async function mirrorRule(
  client: SupabaseClient,
  userId: string,
  policyId: string,
  name: string,
  mode: 'detect' | 'block',
  ruleset: string,
  enabled: boolean,
) {
  const description = `waf-policy:${policyId} ${name}`;
  try {
    const { data: existing } = await client
      .from('cloud_security_rules')
      .select('id')
      .eq('tenant_id', userId)
      .eq('description', description)
      .maybeSingle();
    const row = {
      tenant_id: userId,
      rule_type: 'WAF_OWASP',
      target_domain: '*',
      action: mode === 'block' ? 'Block' : 'Log',
      expression: `ruleset=${ruleset}`,
      description,
      hits_count: 0,
      enabled,
    };
    if (existing?.id) {
      await client.from('cloud_security_rules').update(row).eq('id', existing.id).eq('tenant_id', userId);
      return;
    }
    await client.from('cloud_security_rules').insert(row);
  } catch {
    /* optional table shape may differ; inventory row is the source of truth */
  }
}

async function unmirrorRule(client: SupabaseClient, userId: string, policyId: string) {
  try {
    await client
      .from('cloud_security_rules')
      .delete()
      .eq('tenant_id', userId)
      .like('description', `waf-policy:${policyId}%`);
  } catch {
    /* optional */
  }
}

async function selectPolicies(client: SupabaseClient, userId: string, policyId?: string, ownerIds?: string[]) {
  const ids = ownerIds && ownerIds.length ? ownerIds : [userId];
  const run = (columns: string) => {
    let query = client.from('edge_waf_policies').select(columns);
    query = ids.length === 1 ? query.eq('user_id', ids[0]) : query.in('user_id', ids);
    if (policyId) query = query.eq('id', policyId);
    return query;
  };

  if (policyId) {
    const primary = await run(POLICY_SELECT).maybeSingle();
    if (!primary.error) return { data: primary.data, error: null as { code?: string } | null };
    if (!missingColumn(primary.error.code)) return { data: null, error: primary.error };
    const fallback = await run(POLICY_SELECT_FALLBACK).maybeSingle();
    return { data: fallback.data, error: fallback.error };
  }

  const primary = await run(POLICY_SELECT).order('created_at', { ascending: false }).limit(MAX_POLICY_ROWS);
  if (!primary.error) return { data: primary.data || [], error: null as { code?: string } | null };
  if (!missingColumn(primary.error.code)) return { data: [], error: primary.error };
  const fallback = await run(POLICY_SELECT_FALLBACK).order('created_at', { ascending: false }).limit(MAX_POLICY_ROWS);
  return { data: fallback.data || [], error: fallback.error };
}

export async function createWafPolicy(client: SupabaseClient, input: WafPolicyInput) {
  const name = sanitizePolicyName(input.name);
  if (!name) throw new WafPolicyError('BAD_REQUEST', 'Policy name must be 2–80 characters.');
  const mode =
    input.mode === undefined || input.mode === null || String(input.mode) === ''
      ? 'detect'
      : sanitizeMode(input.mode);
  if (!mode) throw new WafPolicyError('BAD_REQUEST', 'Mode must be detect or block.');
  const ruleset =
    input.ruleset === undefined || input.ruleset === null || input.ruleset === ''
      ? 'owasp_core'
      : sanitizeRuleset(input.ruleset);
  if (!ruleset) throw new WafPolicyError('BAD_REQUEST', 'Ruleset must be owasp_core stored metadata.');
  const targetDomain = sanitizeTargetDomain(input.targetDomain);
  if (targetDomain === null) {
    throw new WafPolicyError('BAD_REQUEST', 'Target domain must be a hostname such as app.example.com.');
  }

  const { data: existing } = await client
    .from('edge_waf_policies')
    .select('id')
    .eq('user_id', input.userId)
    .eq('name', name)
    .maybeSingle();
  if (existing) throw new WafPolicyError('CONFLICT', 'That policy name is already on this account.');

  const connector = getConnector('edge-waf');
  const providerLive = connector?.status === 'real';
  const row: Record<string, unknown> = {
    user_id: input.userId,
    org_id: input.orgId || null,
    name,
    mode,
    ruleset,
    status: 'active',
    provider: providerLive ? 'edge-waf' : 'manual',
    metadata: honestyMeta(providerLive, targetDomain ?? null),
  };
  if (targetDomain) row.target_domain = targetDomain;

  let inserted = await client.from('edge_waf_policies').insert(row).select(POLICY_SELECT).single();
  if (inserted.error && missingColumn(inserted.error.code) && targetDomain) {
    delete row.target_domain;
    inserted = await client.from('edge_waf_policies').insert(row).select(POLICY_SELECT_FALLBACK).single();
  } else if (inserted.error && missingColumn(inserted.error.code)) {
    inserted = await client.from('edge_waf_policies').insert(row).select(POLICY_SELECT_FALLBACK).single();
  }
  if (inserted.error || !inserted.data) {
    throw new WafPolicyError(
      inserted.error?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED',
      persistMessage(inserted.error?.code),
    );
  }

  const created = inserted.data as unknown as { id: string };
  await mirrorRule(client, input.userId, created.id, name, mode, ruleset, true);
  return inserted.data;
}

export async function listWafPolicies(client: SupabaseClient, userId: string, ownerIds?: string[]) {
  const { data, error } = await selectPolicies(client, userId, undefined, ownerIds);
  if (error) throw new WafPolicyError('PERSIST_FAILED', 'WAF policies could not be read.');
  return (data as unknown as Array<Record<string, unknown>>) || [];
}

export async function getWafPolicy(client: SupabaseClient, userId: string, policyId: string, ownerIds?: string[]) {
  if (!isUuid(policyId)) return null;
  const { data, error } = await selectPolicies(client, userId, policyId, ownerIds);
  if (error) throw new WafPolicyError('PERSIST_FAILED', 'The WAF policy could not be read.');
  return (data as unknown as Record<string, unknown> | null) || null;
}

export async function updateWafPolicy(
  client: SupabaseClient,
  userId: string,
  policyId: string,
  patch: {
    name?: unknown;
    mode?: unknown;
    ruleset?: unknown;
    targetDomain?: unknown;
    status?: unknown;
    customRules?: unknown;
    saveCustomRule?: unknown;
    deleteCustomRuleId?: unknown;
  },
) {
  const existing = await getWafPolicy(client, userId, policyId);
  if (!existing) throw new WafPolicyError('NOT_FOUND', 'WAF policy not found.');

  const next: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const currentName = String(existing.name || '');
  const currentMode = sanitizeMode(existing.mode) || 'detect';
  const currentRuleset = sanitizeRuleset(existing.ruleset) || 'owasp_core';
  let nextName = currentName;
  let nextMode = currentMode;
  let nextRuleset = currentRuleset;
  let nextStatus = String(existing.status || 'draft');
  let nextDomain =
    sanitizeTargetDomain(existing.target_domain) ||
    sanitizeTargetDomain((existing.metadata as { target_domain?: unknown } | null)?.target_domain) ||
    null;

  if (patch.name !== undefined) {
    const name = sanitizePolicyName(patch.name);
    if (!name) throw new WafPolicyError('BAD_REQUEST', 'Policy name must be 2–80 characters.');
    if (name !== currentName) {
      const { data: clash } = await client
        .from('edge_waf_policies')
        .select('id')
        .eq('user_id', userId)
        .eq('name', name)
        .maybeSingle();
      if (clash) throw new WafPolicyError('CONFLICT', 'That policy name is already on this account.');
    }
    next.name = name;
    nextName = name;
  }
  if (patch.mode !== undefined) {
    const mode = sanitizeMode(patch.mode);
    if (!mode) throw new WafPolicyError('BAD_REQUEST', 'Mode must be detect or block.');
    next.mode = mode;
    nextMode = mode;
  }
  if (patch.ruleset !== undefined) {
    const ruleset = sanitizeRuleset(patch.ruleset);
    if (!ruleset) throw new WafPolicyError('BAD_REQUEST', 'Ruleset must be owasp_core stored metadata.');
    next.ruleset = ruleset;
    nextRuleset = ruleset;
  }
  if (patch.targetDomain !== undefined) {
    const domain = sanitizeTargetDomain(patch.targetDomain);
    if (domain === null) {
      throw new WafPolicyError('BAD_REQUEST', 'Target domain must be a hostname such as app.example.com.');
    }
    nextDomain = domain ?? null;
    next.target_domain = nextDomain;
    const meta =
      existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? { ...(existing.metadata as Record<string, unknown>) }
        : {};
    meta.target_domain = nextDomain;
    next.metadata = meta;
  }
  if (patch.status !== undefined) {
    const status = sanitizeInventoryStatus(patch.status);
    if (!status) throw new WafPolicyError('BAD_REQUEST', 'Status can be active, draft, or disabled on this desk.');
    next.status = status;
    nextStatus = status;
  }
  if (patch.customRules !== undefined || patch.saveCustomRule !== undefined || patch.deleteCustomRuleId !== undefined) {
    const meta =
      next.metadata && typeof next.metadata === 'object' && !Array.isArray(next.metadata)
        ? { ...(next.metadata as Record<string, unknown>) }
        : existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
          ? { ...(existing.metadata as Record<string, unknown>) }
          : {};
    let rules = customRulesFromMetadata(meta);
    if (patch.customRules !== undefined) {
      if (!Array.isArray(patch.customRules)) {
        throw new WafPolicyError('BAD_REQUEST', 'Custom rules must be a list.');
      }
      rules = customRulesFromMetadata({ customRules: patch.customRules });
    }
    if (patch.saveCustomRule !== undefined) {
      const saved = upsertCustomRule(rules, patch.saveCustomRule);
      if (!saved.ok) throw new WafPolicyError('BAD_REQUEST', saved.error);
      rules = saved.rules;
    }
    if (patch.deleteCustomRuleId !== undefined) {
      const id = String(patch.deleteCustomRuleId || '').trim();
      if (!id) throw new WafPolicyError('BAD_REQUEST', 'Custom rule id is required.');
      rules = removeCustomRule(rules, id);
    }
    meta.customRules = rules as WafCustomRule[];
    next.metadata = meta;
  }

  let updated = await client
    .from('edge_waf_policies')
    .update(next)
    .eq('id', policyId)
    .eq('user_id', userId)
    .select(POLICY_SELECT)
    .maybeSingle();
  if (updated.error && missingColumn(updated.error.code)) {
    delete next.target_domain;
    updated = await client
      .from('edge_waf_policies')
      .update(next)
      .eq('id', policyId)
      .eq('user_id', userId)
      .select(POLICY_SELECT_FALLBACK)
      .maybeSingle();
  }
  if (updated.error || !updated.data) {
    throw new WafPolicyError(
      updated.error?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED',
      persistMessage(updated.error?.code),
    );
  }

  await mirrorRule(client, userId, policyId, nextName, nextMode, nextRuleset, nextStatus !== 'disabled');
  return updated.data;
}

export async function deleteWafPolicy(client: SupabaseClient, userId: string, policyId: string) {
  const existing = await getWafPolicy(client, userId, policyId);
  if (!existing) throw new WafPolicyError('NOT_FOUND', 'WAF policy not found.');
  const { error } = await client.from('edge_waf_policies').delete().eq('id', policyId).eq('user_id', userId);
  if (error) throw new WafPolicyError('PERSIST_FAILED', 'The WAF policy was not deleted.');
  await unmirrorRule(client, userId, policyId);
  return existing;
}
