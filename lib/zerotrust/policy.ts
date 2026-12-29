/**
 * Zero Trust policy model and evaluation. Client-safe.
 * Access is denied unless a policy explicitly allows it.
 */

export type Decision = 'allow' | 'deny' | 'bypass' | 'service';

export type PolicyRules = {
  emails: string[];
  domains: string[];
  groups: string[];
  ips: string[];
  serviceTokens: string[];
  excludeEmails: string[];
  requireMfa: boolean;
  everyone: boolean;
  /** Allowed hours in UTC, inclusive start and exclusive end. */
  hours: { start: number; end: number } | null;
};

export type Policy = { id: string; name: string; decision: Decision; rules: PolicyRules };
export type Group = { id: string; name: string; emails: string[]; domains: string[] };

export type Identity = {
  email?: string;
  ip: string;
  mfa?: boolean;
  serviceTokenId?: string;
  now?: Date;
};

export type Verdict = { allowed: boolean; policyId: string | null; policyName: string; reason: string };

export type GatewayMatch = { ips: string[]; paths: string[]; methods: string[]; userAgents: string[] };
export type GatewayRule = {
  id: string;
  name: string;
  appId: string | null;
  priority: number;
  match: GatewayMatch;
  action: 'block' | 'allow' | 'rate_limit';
  limitPerMinute: number;
  enabled: boolean;
};

const EMAIL_RE = /^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function list(value: unknown, max = 200): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\n,]/) : [];
  return Array.from(new Set(raw.map((item) => String(item ?? '').trim()).filter(Boolean))).slice(0, max);
}

export const cleanEmails = (v: unknown) => list(v).map((s) => s.toLowerCase()).filter((s) => EMAIL_RE.test(s));
export const cleanDomains = (v: unknown) => list(v).map((s) => s.toLowerCase().replace(/^@/, '')).filter((s) => DOMAIN_RE.test(s));
export const cleanIds = (v: unknown) => list(v).filter((s) => UUID_RE.test(s));
export const isEmail = (v: string) => EMAIL_RE.test(v) && v.length <= 254;

function ipv4(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null;
    n = n * 256 + Number(part);
  }
  return n;
}

export function isIpRange(value: string): boolean {
  const [ip, bits, extra] = value.split('/');
  if (extra !== undefined) return false;
  if (ipv4(ip) !== null) return bits === undefined || (/^\d{1,2}$/.test(bits) && Number(bits) <= 32);
  return bits === undefined && /^[0-9a-f:]+$/i.test(ip) && ip.includes(':');
}

export const cleanIps = (v: unknown) => list(v).map((s) => s.toLowerCase()).filter(isIpRange);

export function ipMatches(ip: string, ranges: string[]): boolean {
  const addr = ip.trim().toLowerCase().replace(/^::ffff:/, '');
  return ranges.some((range) => {
    const [base, bits] = range.split('/');
    if (bits === undefined) return base === addr;
    const a = ipv4(addr);
    const b = ipv4(base);
    if (a === null || b === null) return false;
    const size = 2 ** (32 - Number(bits));
    return Math.floor(a / size) === Math.floor(b / size);
  });
}

export function parseRules(input: unknown): PolicyRules {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const h = r.hours && typeof r.hours === 'object' ? (r.hours as Record<string, unknown>) : null;
  const start = Number(h?.start);
  const end = Number(h?.end);
  const hours =
    h && Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < 24 && end > 0 && end <= 24 && start !== end
      ? { start, end }
      : null;
  return {
    emails: cleanEmails(r.emails),
    domains: cleanDomains(r.domains),
    groups: cleanIds(r.groups),
    ips: cleanIps(r.ips),
    serviceTokens: cleanIds(r.serviceTokens),
    excludeEmails: cleanEmails(r.excludeEmails),
    requireMfa: r.requireMfa === true,
    everyone: r.everyone === true,
    hours,
  };
}

export function policyProblem(decision: Decision, rules: PolicyRules): string | null {
  const people = rules.emails.length + rules.domains.length + rules.groups.length;
  if (decision === 'service' && !rules.serviceTokens.length) return 'Choose at least one service token.';
  if (decision === 'bypass' && !rules.ips.length) return 'A bypass policy needs at least one IP address or range.';
  if (decision === 'allow' && !people && !rules.everyone) return 'Add emails, email domains, or a group to allow.';
  if (decision === 'deny' && !people && !rules.ips.length && !rules.everyone) return 'Add who this policy denies.';
  return null;
}

function inHours(hours: PolicyRules['hours'], now: Date): boolean {
  if (!hours) return true;
  const h = now.getUTCHours();
  return hours.start < hours.end ? h >= hours.start && h < hours.end : h >= hours.start || h < hours.end;
}

function personMatches(rules: PolicyRules, email: string, groups: Group[]): boolean {
  if (!email) return false;
  if (rules.excludeEmails.includes(email)) return false;
  if (rules.everyone) return true;
  const domain = email.split('@')[1] || '';
  if (rules.emails.includes(email) || rules.domains.includes(domain)) return true;
  return groups.some((g) => rules.groups.includes(g.id) && (g.emails.includes(email) || g.domains.includes(domain)));
}

function matches(policy: Policy, who: Identity, groups: Group[]): boolean {
  const r = policy.rules;
  const email = (who.email || '').toLowerCase();
  if (!inHours(r.hours, who.now || new Date())) return false;
  if (r.ips.length && !ipMatches(who.ip, r.ips)) return false;
  if (policy.decision === 'bypass') return r.ips.length > 0;
  if (policy.decision === 'service') return Boolean(who.serviceTokenId && r.serviceTokens.includes(who.serviceTokenId));
  if (policy.decision === 'deny') {
    const people = r.emails.length + r.domains.length + r.groups.length;
    if (!people && !r.everyone) return r.ips.length > 0;
    return personMatches(r, email, groups);
  }
  if (who.serviceTokenId) return false;
  if (r.requireMfa && !who.mfa) return false;
  return personMatches(r, email, groups);
}

/** Deny policies win. Otherwise the first matching policy in app order grants access. */
export function evaluateAccess(policies: Policy[], who: Identity, groups: Group[]): Verdict {
  for (const policy of policies) {
    if (policy.decision === 'deny' && matches(policy, who, groups)) {
      return { allowed: false, policyId: policy.id, policyName: policy.name, reason: `Denied by ${policy.name}` };
    }
  }
  for (const policy of policies) {
    if (policy.decision !== 'deny' && matches(policy, who, groups)) {
      return { allowed: true, policyId: policy.id, policyName: policy.name, reason: `Allowed by ${policy.name}` };
    }
  }
  return { allowed: false, policyId: null, policyName: '', reason: 'No policy allows this request' };
}

/** Whether an email could ever be allowed, used before sending a sign-in code. */
export function emailMaySignIn(policies: Policy[], email: string, groups: Group[]): boolean {
  const e = email.toLowerCase();
  return policies.some((p) => p.decision === 'allow' && personMatches(p.rules, e, groups));
}

export function parseGatewayMatch(input: unknown): GatewayMatch {
  const m = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
  return {
    ips: cleanIps(m.ips),
    paths: list(m.paths, 50).filter((p) => p.startsWith('/') && p.length <= 200),
    methods: list(m.methods, 10).map((s) => s.toUpperCase()).filter((s) => methods.has(s)),
    userAgents: list(m.userAgents, 50).map((s) => s.toLowerCase().slice(0, 100)),
  };
}

export function gatewayRuleMatches(match: GatewayMatch, req: { ip: string; path: string; method: string; userAgent: string }): boolean {
  const any = match.ips.length + match.paths.length + match.methods.length + match.userAgents.length;
  if (!any) return false;
  if (match.ips.length && !ipMatches(req.ip, match.ips)) return false;
  if (match.paths.length && !match.paths.some((p) => req.path.startsWith(p))) return false;
  if (match.methods.length && !match.methods.includes(req.method.toUpperCase())) return false;
  if (match.userAgents.length && !match.userAgents.some((ua) => req.userAgent.toLowerCase().includes(ua))) return false;
  return true;
}

export function cleanHttpUrl(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw || raw.length > 300) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    return `${url.protocol}//${url.host}${url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

export function cleanOrigin(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (/^tcp:\/\/[a-zA-Z0-9.-]+:\d{1,5}$/.test(raw)) return raw;
  return cleanHttpUrl(raw);
}
