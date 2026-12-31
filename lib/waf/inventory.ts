import { getActivePlans, type PlanDefinition } from '@/lib/platform/plan-registry';
import { customRulesFromMetadata, expressionFor, type WafCustomRule } from '@/lib/waf/customRules';

export const MIN_POLICY_NAME = 2;
export const MAX_POLICY_NAME = 80;
export const MAX_POLICY_ROWS = 100;
export const MAX_RULESET_LEN = 40;

export const WAF_STATUSES = ['draft', 'provisioning', 'active', 'failed', 'disabled'] as const;
export type WafInventoryStatus = (typeof WAF_STATUSES)[number];

export const WAF_MODES = ['detect', 'block'] as const;
export type WafMode = (typeof WAF_MODES)[number];

export const WAF_RULESETS = ['owasp_core'] as const;
export type WafRuleset = (typeof WAF_RULESETS)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HOST_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

export const ADAPTER_ABSENT = {
  configured: false,
  reachable: false,
  fleet: false,
  status: 'later' as const,
  title: 'WAF adapter is not attached',
  detail:
    'Policy names, detect or block mode, and ruleset metadata are stored for this signed-in account. Active policies inspect public /c/ and /w/ requests on this deployment. The edge-waf connector is still later, so this is not a managed WAF fleet. Rule hits and blocked attacks stay unpublished.',
} as const;

export type WafCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

export type WafRuleView = {
  id: string;
  policyId: string;
  kind: 'ruleset' | 'custom';
  name: string;
  ruleset: WafRuleset;
  mode: WafMode;
  expression: string;
  hits: null;
  blocked: null;
};

export type WafPolicyView = {
  id: string;
  name: string;
  mode: WafMode;
  modeLabel: string;
  ruleset: WafRuleset;
  rulesetLabel: string;
  targetDomain: string | null;
  inventoryStatus: WafInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  hits: null;
  blocked: null;
  rules: WafRuleView[];
  customRules: WafCustomRule[];
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function isHostname(value: string): boolean {
  const host = value.replace(/\.$/, '').toLowerCase();
  if (!host || host.length > 253) return false;
  const labels = host.split('.');
  return labels.every((label) => label.length >= 1 && label.length <= 63 && HOST_LABEL_RE.test(label));
}

export function sanitizePolicyName(raw: unknown): string | null {
  const input = String(raw || '');
  if (/[\0\r\n<>]/.test(input)) return null;
  const name = input.trim().replace(/\s+/g, ' ');
  if (name.length < MIN_POLICY_NAME || name.length > MAX_POLICY_NAME) return null;
  return name;
}

export function sanitizeTargetDomain(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const domain = String(raw)
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
  if (!domain) return undefined;
  if (domain.length > 253 || domain.includes('..') || domain.includes('/') || domain.includes(':')) return null;
  if (!domain.includes('.') || !isHostname(domain)) return null;
  return domain;
}

export function sanitizeMode(raw: unknown): WafMode | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim().toLowerCase();
  if (value === 'detect' || value === 'block') return value;
  return null;
}

export function sanitizeRuleset(raw: unknown): WafRuleset | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim().toLowerCase();
  if (value.length > MAX_RULESET_LEN) return null;
  if (value === 'owasp_core') return value;
  return null;
}

export function sanitizeInventoryStatus(raw: unknown): 'active' | 'draft' | 'disabled' | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim().toLowerCase();
  if (value === 'active' || value === 'draft' || value === 'disabled') return value;
  return null;
}

export function inventoryStatus(raw: unknown): WafInventoryStatus {
  const value = String(raw || 'draft').toLowerCase();
  if (value === 'provisioning' || value === 'active' || value === 'failed' || value === 'disabled') {
    return value;
  }
  return 'draft';
}

export function inventoryStatusLabel(status: WafInventoryStatus): string {
  if (status === 'disabled') return 'Disabled';
  if (status === 'failed') return 'Recorded as failed';
  if (status === 'provisioning') return 'Queued for adapter';
  if (status === 'active') return 'Active — inspects /c/ and /w/';
  return 'Stored, not inspecting';
}

export function runtimeStatusLabel(status?: WafInventoryStatus): string {
  if (status === 'disabled' || status === 'failed') return 'Not inspecting';
  if (status === 'active' || status === 'draft') return 'In-process inspect on this deployment';
  return 'Adapter not attached';
}

export function modeLabel(mode: WafMode): string {
  return mode === 'block' ? 'Block intent' : 'Detect intent';
}

export function rulesetLabel(ruleset: WafRuleset): string {
  return ruleset === 'owasp_core' ? 'OWASP Core ruleset metadata' : ruleset;
}

export function adapterProbe() {
  const coraza = String(process.env.CORAZA_URL || process.env.WAF_INSPECT_URL || '').trim();
  if (coraza) {
    return {
      configured: true,
      reachable: false,
      fleet: false,
      status: 'later' as const,
      title: 'Coraza inspect adapter configured',
      detail:
        'Inspect and public request checks prefer Coraza when it answers. The in-process inspector remains the fallback. This is not a managed WAF fleet.',
    };
  }
  return { ...ADAPTER_ABSENT };
}

export function catalogPlans(): WafCatalogPlan[] {
  return getActivePlans('waf').map((plan: PlanDefinition) => ({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    monthlyPaise: plan.price_monthly_paise,
    features: plan.features.filter(
      (feature) => !/scrubbing|OWASP WAF|blocked attack|rule hit|Cloudflare|AWS WAF/i.test(feature),
    ),
  }));
}

export function backendCopy() {
  const probe = adapterProbe();
  return {
    ...probe,
    title: 'WAF policy inventory',
    detail: probe.detail,
  };
}

export function meterCopy() {
  return {
    hits: null as number | null,
    blocked: null as number | null,
    requests: null as number | null,
    detail: 'Rule hits, blocked attacks, and request volume are not published on this desk.',
  };
}

export function honestyCopy() {
  return 'Active policies inspect public /c/ and /w/ requests on this deployment. Live rule hits, blocked-attack counts, and a managed WAF fleet are not published on this desk.';
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  return {};
}

export function targetDomainFromRow(row: { target_domain?: unknown; metadata?: unknown }): string | null {
  if (row.target_domain) {
    const sanitized = sanitizeTargetDomain(row.target_domain);
    return sanitized || null;
  }
  const meta = asRecord(row.metadata);
  const sanitized = sanitizeTargetDomain(meta.target_domain);
  return sanitized || null;
}

export function mapRule(policy: {
  id: string;
  ruleset: WafRuleset;
  mode: WafMode;
}): WafRuleView {
  return {
    id: `${policy.id}:ruleset`,
    policyId: policy.id,
    kind: 'ruleset',
    name: rulesetLabel(policy.ruleset),
    ruleset: policy.ruleset,
    mode: policy.mode,
    expression: `ruleset=${policy.ruleset}`,
    hits: null,
    blocked: null,
  };
}

export function mapPolicy(row: {
  id?: unknown;
  name?: unknown;
  mode?: unknown;
  ruleset?: unknown;
  target_domain?: unknown;
  metadata?: unknown;
  status?: unknown;
  provider?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}): WafPolicyView {
  const status = inventoryStatus(row.status);
  const mode = sanitizeMode(row.mode) || 'detect';
  const ruleset = sanitizeRuleset(row.ruleset) || 'owasp_core';
  const id = String(row.id || '');
  const view: Omit<WafPolicyView, 'rules' | 'customRules'> = {
    id,
    name: String(row.name || ''),
    mode,
    modeLabel: modeLabel(mode),
    ruleset,
    rulesetLabel: rulesetLabel(ruleset),
    targetDomain: targetDomainFromRow(row),
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(status),
    provider: String(row.provider || 'manual'),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
    hits: null,
    blocked: null,
  };
  const customRules = customRulesFromMetadata(row.metadata);
  const customViews: WafRuleView[] = customRules.map((rule) => ({
    id: `${id}:custom:${rule.id}`,
    policyId: id,
    kind: 'custom',
    name: rule.name,
    ruleset,
    mode,
    expression: expressionFor(rule),
    hits: null,
    blocked: null,
  }));
  return { ...view, customRules, rules: [mapRule({ id, ruleset, mode }), ...customViews] };
}
