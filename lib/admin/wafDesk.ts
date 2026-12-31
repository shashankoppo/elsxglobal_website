/**
 * Staff VaultWAF operator helpers — inventory mapping only.
 * Never dumps metadata, invents rule hits, or claims live WAF enforcement.
 */

import {
  adapterProbe,
  honestyCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  mapRule,
  meterCopy,
  modeLabel,
  runtimeStatusLabel,
  rulesetLabel,
  sanitizeMode,
  sanitizeRuleset,
  targetDomainFromRow,
  type WafInventoryStatus,
  type WafMode,
  type WafRuleView,
  type WafRuleset,
} from '@/lib/waf/inventory';

export type WafAdapterProbe = ReturnType<typeof adapterProbe>;

export type AdminWafPolicy = {
  id: string;
  name: string;
  mode: WafMode;
  modeLabel: string;
  ruleset: WafRuleset;
  rulesetLabel: string;
  targetDomain: string | null;
  status: WafInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  adapterStatusLabel: string;
  provider: string;
  externalId: string | null;
  orgId: string | null;
  createdAt: string;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  hits: null;
  blocked: null;
  rules: WafRuleView[];
};

type PolicyRow = {
  id?: unknown;
  user_id?: unknown;
  org_id?: unknown;
  name?: unknown;
  mode?: unknown;
  ruleset?: unknown;
  target_domain?: unknown;
  status?: unknown;
  provider?: unknown;
  external_id?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|hash|metadata|hits/i;

/** Explicit staff columns. Metadata jsonb, hit counters, and credential-like fields stay out. */
export const WAF_STAFF_SELECT =
  'id, user_id, org_id, name, mode, ruleset, target_domain, status, provider, external_id, created_at, updated_at';

export const WAF_STAFF_SELECT_CORE =
  'id, user_id, org_id, name, mode, ruleset, status, provider, external_id, created_at, updated_at';

export const WAF_INVENTORY_LIMIT = 500;

export function isMissingWafColumn(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

export function stripWafSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown; org_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const orgId = String(row.org_id || '').trim();
  return isUuid(orgId) ? orgId : '';
}

export function adapterStatusLabel(): string {
  return runtimeStatusLabel('active');
}

export function staffWafBackendCopy() {
  const probe = adapterProbe();
  return {
    configured: probe.configured,
    reachable: probe.reachable,
    fleet: false as const,
    hits: false as const,
    blocked: false as const,
    title: 'WAF adapter is not attached',
    detail:
      'Staff inventory lists stored customer policies across accounts. Active policies inspect public /c/ and /w/ requests on this deployment. The edge-waf connector is still later, so this is not a managed WAF fleet. Rule hits and blocked attacks stay unpublished.',
    honesty: honestyCopy(),
    meters: meterCopy(),
  };
}

export function wafInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No WAF policies',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function mapAdminWafPolicy(row: PolicyRow, ownerEmail: string): AdminWafPolicy {
  const status = inventoryStatus(row.status);
  const mode = sanitizeMode(row.mode) || 'detect';
  const ruleset = sanitizeRuleset(row.ruleset) || 'owasp_core';
  const id = String(row.id || '');
  const tenantId = String(row.user_id || '');
  return {
    id,
    name: String(row.name || ''),
    mode,
    modeLabel: modeLabel(mode),
    ruleset,
    rulesetLabel: rulesetLabel(ruleset),
    targetDomain: targetDomainFromRow({ target_domain: row.target_domain }),
    status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(status),
    adapterStatusLabel: runtimeStatusLabel(status),
    provider: String(row.provider || 'manual'),
    externalId: row.external_id ? String(row.external_id) : null,
    orgId: row.org_id ? String(row.org_id) : null,
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    tenantId,
    ownerEmail: ownerEmail || '',
    hits: null,
    blocked: null,
    rules: [mapRule({ id, ruleset, mode })],
  };
}

export function policyMatchesQuery(policy: AdminWafPolicy, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    policy.name,
    policy.id,
    policy.tenantId,
    policy.ownerEmail,
    policy.targetDomain || '',
    policy.mode,
    policy.modeLabel,
    policy.ruleset,
    policy.rulesetLabel,
    policy.status,
    policy.inventoryStatusLabel,
    policy.adapterStatusLabel,
    policy.provider,
    policy.orgId || '',
    policy.externalId || '',
    ...policy.rules.map((rule) => `${rule.name} ${rule.expression}`),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizePolicies(policies: AdminWafPolicy[]) {
  return {
    policies: policies.length,
    draft: policies.filter((item) => item.status === 'draft').length,
    disabled: policies.filter((item) => item.status === 'disabled').length,
    detect: policies.filter((item) => item.mode === 'detect').length,
    block: policies.filter((item) => item.mode === 'block').length,
    hits: null as null,
    blocked: null as null,
  };
}

export function staffSafeWafRow(row: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripWafSecrets(row);
  delete cleaned.metadata;
  delete cleaned.hits;
  delete cleaned.blocked;
  delete cleaned.hits_count;
  return cleaned;
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
