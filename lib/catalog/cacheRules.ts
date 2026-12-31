/** Pure cache-rule matching for this deployment. Not a PoP fleet. */

export type CacheRuleRow = {
  id: string;
  name?: string | null;
  status: string | null;
  metadata: Record<string, unknown> | null;
  updated_at?: string | null;
};

export type CacheRuleResolution = {
  ttlSeconds: number;
  skipCache: boolean;
  matched: boolean;
  ruleId: string | null;
  ruleName: string | null;
};

function asMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  return {};
}

export function cacheRuleHostApplies(ruleHost: string, requestHost: string): boolean {
  const target = ruleHost.trim().toLowerCase();
  if (!target) return true;
  const host = requestHost.trim().toLowerCase().split(':')[0];
  return host === target || host.endsWith(`.${target}`);
}

export function sanitizeCacheRuleMatch(raw: unknown): string | null {
  const value = String(raw ?? '').trim() || '/';
  if (value === '*' || value === '/*') return '/*';
  if (!value.startsWith('/')) return null;
  if (value.length > 200) return null;
  if (value !== '/' && !/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/.test(value)) return null;
  return value.replace(/\/+$/, '') || '/';
}

export function cacheRulePathMatches(match: string, path: string): boolean {
  const needle = sanitizeCacheRuleMatch(match) || '/';
  const target = path.startsWith('/') ? path : `/${path}`;
  if (needle === '/*' || needle === '/') return true;
  return target === needle || target.startsWith(`${needle}/`);
}

export function cacheRuleSkips(meta: Record<string, unknown>): boolean {
  const skip = String(meta.skip || '').trim().toLowerCase();
  if (skip === 'on' || skip === 'true' || skip === 'bypass') return true;
  const ttl = Number(meta.ttl);
  return Number.isFinite(ttl) && ttl <= 0;
}

export function sanitizeCacheRuleTtl(raw: unknown, skip: boolean): number | null {
  if (skip) return 0;
  if (raw === undefined || raw === null || raw === '') return 3600;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const ttl = Math.floor(value);
  if (ttl < 0 || ttl > 86400) return null;
  return ttl;
}

export function sanitizeCacheRulePriority(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 100;
  return Math.min(1000, Math.max(1, Math.floor(value)));
}

function matchSpecificity(match: string): number {
  const needle = sanitizeCacheRuleMatch(match) || '/';
  if (needle === '/*' || needle === '/') return 0;
  return needle.length;
}

export function pickCacheRule(
  rows: CacheRuleRow[],
  input: { host: string; path: string; fallbackTtl: number },
): CacheRuleResolution {
  const ranked = rows
    .filter((row) => String(row.status || '') !== 'disabled')
    .map((row) => ({ row, meta: asMeta(row.metadata) }))
    .filter(({ meta }) => cacheRuleHostApplies(String(meta.hostname || ''), input.host))
    .filter(({ meta }) => cacheRulePathMatches(String(meta.match || '/'), input.path))
    .sort((left, right) => {
      const priority = sanitizeCacheRulePriority(left.meta.priority) - sanitizeCacheRulePriority(right.meta.priority);
      if (priority !== 0) return priority;
      const specificity =
        matchSpecificity(String(right.meta.match || '/')) - matchSpecificity(String(left.meta.match || '/'));
      if (specificity !== 0) return specificity;
      const leftHost = String(left.meta.hostname || '').trim() ? 1 : 0;
      const rightHost = String(right.meta.hostname || '').trim() ? 1 : 0;
      if (rightHost !== leftHost) return rightHost - leftHost;
      return String(right.row.updated_at || '').localeCompare(String(left.row.updated_at || ''));
    });
  const winner = ranked[0];
  if (!winner) {
    return { ttlSeconds: input.fallbackTtl, skipCache: false, matched: false, ruleId: null, ruleName: null };
  }
  const skipCache = cacheRuleSkips(winner.meta);
  const ttl = Number(winner.meta.ttl);
  const ttlSeconds = skipCache ? 0 : Number.isFinite(ttl) ? Math.max(0, Math.floor(ttl)) : input.fallbackTtl;
  return {
    ttlSeconds,
    skipCache: skipCache || ttlSeconds <= 0,
    matched: true,
    ruleId: String(winner.row.id),
    ruleName: winner.row.name ? String(winner.row.name) : null,
  };
}
