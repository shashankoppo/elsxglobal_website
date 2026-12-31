/** Stored custom WAF expressions. Matching is local to this deployment. */

export const WAF_CUSTOM_FIELDS = ['url', 'path', 'query', 'user-agent', 'body'] as const;
export const WAF_CUSTOM_OPERATORS = ['contains', 'equals', 'starts_with'] as const;
export const MAX_CUSTOM_RULES = 20;
export const MAX_CUSTOM_VALUE = 200;
export const MAX_CUSTOM_NAME = 80;

export type WafCustomField = (typeof WAF_CUSTOM_FIELDS)[number];
export type WafCustomOperator = (typeof WAF_CUSTOM_OPERATORS)[number];

export type WafCustomRule = {
  id: string;
  name: string;
  field: WafCustomField;
  operator: WafCustomOperator;
  value: string;
  enabled: boolean;
};

export type WafCustomInspectInput = {
  url: string;
  userAgent?: string;
  body?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function isCustomField(value: string): value is WafCustomField {
  return (WAF_CUSTOM_FIELDS as readonly string[]).includes(value);
}

export function isCustomOperator(value: string): value is WafCustomOperator {
  return (WAF_CUSTOM_OPERATORS as readonly string[]).includes(value);
}

export function sanitizeCustomRuleName(raw: unknown): string | null {
  const name = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > MAX_CUSTOM_NAME) return null;
  return name;
}

export function sanitizeCustomRuleValue(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value || value.length > MAX_CUSTOM_VALUE) return null;
  return value;
}

export function expressionFor(rule: Pick<WafCustomRule, 'field' | 'operator' | 'value'>): string {
  return `${rule.field} ${rule.operator} ${rule.value}`;
}

export function parseCustomRule(raw: unknown): WafCustomRule | null {
  const row = asRecord(raw);
  const name = sanitizeCustomRuleName(row.name);
  const field = String(row.field || '').trim().toLowerCase();
  const operator = String(row.operator || '').trim().toLowerCase().replace(/\s+/g, '_');
  const value = sanitizeCustomRuleValue(row.value);
  if (!name || !isCustomField(field) || !isCustomOperator(operator) || !value) return null;
  const id = String(row.id || '').trim() || `${field}:${operator}:${value}`.slice(0, 80);
  return {
    id,
    name,
    field,
    operator,
    value,
    enabled: row.enabled === false ? false : true,
  };
}

export function customRulesFromMetadata(metadata: unknown): WafCustomRule[] {
  const meta = asRecord(metadata);
  const list = Array.isArray(meta.customRules) ? meta.customRules : [];
  const rules: WafCustomRule[] = [];
  for (const item of list) {
    const parsed = parseCustomRule(item);
    if (!parsed) continue;
    if (rules.some((rule) => rule.id === parsed.id)) continue;
    rules.push(parsed);
    if (rules.length >= MAX_CUSTOM_RULES) break;
  }
  return rules;
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    const cut = url.split('?')[0] || url;
    return cut.startsWith('/') ? cut : `/${cut}`;
  }
}

function queryOf(url: string): string {
  try {
    return new URL(url).search.replace(/^\?/, '');
  } catch {
    const idx = url.indexOf('?');
    return idx >= 0 ? url.slice(idx + 1) : '';
  }
}

function haystack(input: WafCustomInspectInput, field: WafCustomField): string {
  if (field === 'url') return input.url;
  if (field === 'path') return pathOf(input.url);
  if (field === 'query') return queryOf(input.url);
  if (field === 'user-agent') return String(input.userAgent || '');
  return String(input.body || '');
}

function matches(hay: string, operator: WafCustomOperator, needle: string): boolean {
  const left = hay.toLowerCase();
  const right = needle.toLowerCase();
  if (operator === 'equals') return left === right;
  if (operator === 'starts_with') return left.startsWith(right);
  return left.includes(right);
}

export function matchCustomRules(input: WafCustomInspectInput, rules: WafCustomRule[] | undefined): WafCustomRule | null {
  if (!rules?.length) return null;
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (matches(haystack(input, rule.field), rule.operator, rule.value)) return rule;
  }
  return null;
}

export function upsertCustomRule(existing: WafCustomRule[], input: unknown): { ok: true; rules: WafCustomRule[] } | { ok: false; error: string } {
  const parsed = parseCustomRule(input);
  if (!parsed) {
    return { ok: false, error: 'Custom rule needs a name, field, operator, and value.' };
  }
  const next = existing.filter((rule) => rule.id !== parsed.id);
  if (next.length >= MAX_CUSTOM_RULES) {
    return { ok: false, error: 'A policy can store at most 20 custom rules.' };
  }
  next.push(parsed);
  return { ok: true, rules: next };
}

export function removeCustomRule(existing: WafCustomRule[], id: string): WafCustomRule[] {
  return existing.filter((rule) => rule.id !== id);
}
