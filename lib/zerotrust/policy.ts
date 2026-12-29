/**
 * Zero Trust policy model and evaluation. Client-safe.
 * Access is denied unless a policy explicitly allows it.
 */

export type Decision = 'allow' | 'deny' | 'bypass' | 'service';

export const LOGIN_METHODS = ['otp', 'portal', 'sso'] as const;
export type LoginMethod = (typeof LOGIN_METHODS)[number];
export const OS_NAMES = ['windows', 'macos', 'linux', 'ios', 'android', 'chromeos'] as const;

export type PolicyRules = {
  emails: string[];
  domains: string[];
  groups: string[];
  ips: string[];
  serviceTokens: string[];
  excludeEmails: string[];
  requireMfa: boolean;
  everyone: boolean;
  /** Allowed hours in the policy time zone, inclusive start and exclusive end. */
  hours: { start: number; end: number } | null;
  includeLists: string[];
  ipLists: string[];
  idpGroups: string[];
  requireGroups: string[];
  requireIdpGroups: string[];
  excludeDomains: string[];
  excludeGroups: string[];
  excludeIps: string[];
  excludeLists: string[];
  methods: LoginMethod[];
  countries: string[];
  excludeCountries: string[];
  days: number[];
  timezone: string;
  expiresAt: string | null;
  sessionMinutes: number;
  requireDevice: boolean;
  os: string[];
  approval: boolean;
  approvalMinutes: number;
  justification: boolean;
};

export type Policy = { id: string; name: string; decision: Decision; rules: PolicyRules };
export type Group = { id: string; name: string; emails: string[]; domains: string[] };
export type ZtList = { id: string; name: string; kind: 'ip' | 'email' | 'domain'; items: string[] };

export type Identity = {
  email?: string;
  ip: string;
  mfa?: boolean;
  serviceTokenId?: string;
  now?: Date;
  method?: LoginMethod;
  country?: string;
  idpGroups?: string[];
  deviceApproved?: boolean;
  os?: string;
  /** Policy ids with a live approval for this person and application. */
  approvals?: string[];
};

export type Verdict = {
  allowed: boolean;
  policyId: string | null;
  policyName: string;
  reason: string;
  needsApproval?: boolean;
};

export type GatewayMatch = { ips: string[]; paths: string[]; methods: string[]; userAgents: string[]; countries: string[]; ipLists: string[] };
export type GatewayRule = {
  id: string;
  name: string;
  appId: string | null;
  priority: number;
  match: GatewayMatch;
  action: 'block' | 'allow' | 'rate_limit' | 'log';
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

export const cleanEmails = (v: unknown, max = 200) => list(v, max).map((s) => s.toLowerCase()).filter((s) => EMAIL_RE.test(s));
export const cleanDomains = (v: unknown, max = 200) => list(v, max).map((s) => s.toLowerCase().replace(/^@/, '')).filter((s) => DOMAIN_RE.test(s));
export const cleanIds = (v: unknown) => list(v).filter((s) => UUID_RE.test(s));
export const cleanCountries = (v: unknown) => list(v, 250).map((s) => s.toUpperCase()).filter((s) => /^[A-Z]{2}$/.test(s));
export const cleanTags = (v: unknown) => list(v, 100).map((s) => s.slice(0, 120));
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

function ipv6(ip: string): number[] | null {
  if (!ip.includes(':') || !/^[0-9a-f:]+$/i.test(ip)) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - left.length - right.length;
  if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
  const groups = [...left, ...Array<string>(halves.length === 2 ? fill : 0).fill('0'), ...right];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

export function isIpRange(value: string): boolean {
  const [ip, bits, extra] = value.split('/');
  if (extra !== undefined) return false;
  if (ipv4(ip) !== null) return bits === undefined || (/^\d{1,2}$/.test(bits) && Number(bits) <= 32);
  return ipv6(ip) !== null && (bits === undefined || (/^\d{1,3}$/.test(bits) && Number(bits) <= 128));
}

export const cleanIps = (v: unknown, max = 200) => list(v, max).map((s) => s.toLowerCase()).filter(isIpRange);

export function ipMatches(ip: string, ranges: string[]): boolean {
  const addr = ip.trim().toLowerCase().replace(/^::ffff:/, '');
  const a4 = ipv4(addr);
  const a6 = a4 === null ? ipv6(addr) : null;
  return ranges.some((range) => {
    const [base, bits] = range.split('/');
    const b4 = ipv4(base);
    if (b4 !== null) {
      if (a4 === null) return false;
      const size = 2 ** (32 - (bits === undefined ? 32 : Number(bits)));
      return Math.floor(a4 / size) === Math.floor(b4 / size);
    }
    const b6 = ipv6(base);
    if (!a6 || !b6) return false;
    let left = bits === undefined ? 128 : Number(bits);
    for (let i = 0; i < 8 && left > 0; i++, left -= 16) {
      const mask = left >= 16 ? 0xffff : (0xffff << (16 - left)) & 0xffff;
      if ((a6[i] & mask) !== (b6[i] & mask)) return false;
    }
    return true;
  });
}

function clampInt(v: unknown, min: number, max: number, fallback: number) {
  const n = Math.round(Number(v));
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function validTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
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
  const tz = String(r.timezone || 'UTC').slice(0, 64);
  const exp = r.expiresAt ? Date.parse(String(r.expiresAt)) : NaN;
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
    includeLists: cleanIds(r.includeLists),
    ipLists: cleanIds(r.ipLists),
    idpGroups: cleanTags(r.idpGroups),
    requireGroups: cleanIds(r.requireGroups),
    requireIdpGroups: cleanTags(r.requireIdpGroups),
    excludeDomains: cleanDomains(r.excludeDomains),
    excludeGroups: cleanIds(r.excludeGroups),
    excludeIps: cleanIps(r.excludeIps),
    excludeLists: cleanIds(r.excludeLists),
    methods: list(r.methods).filter((m): m is LoginMethod => (LOGIN_METHODS as readonly string[]).includes(m)),
    countries: cleanCountries(r.countries),
    excludeCountries: cleanCountries(r.excludeCountries),
    days: list(r.days).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    timezone: validTimezone(tz) ? tz : 'UTC',
    expiresAt: Number.isFinite(exp) ? new Date(exp).toISOString() : null,
    sessionMinutes: clampInt(r.sessionMinutes, 0, 43200, 0),
    requireDevice: r.requireDevice === true,
    os: list(r.os).filter((o) => (OS_NAMES as readonly string[]).includes(o)),
    approval: r.approval === true,
    approvalMinutes: clampInt(r.approvalMinutes, 5, 43200, 240),
    justification: r.justification === true,
  };
}

const peopleCount = (r: PolicyRules) => r.emails.length + r.domains.length + r.groups.length + r.includeLists.length + r.idpGroups.length;

export function policyProblem(decision: Decision, rules: PolicyRules): string | null {
  const people = peopleCount(rules);
  const ipScope = rules.ips.length + rules.ipLists.length;
  if (decision === 'service' && !rules.serviceTokens.length) return 'Choose at least one service token.';
  if (decision === 'bypass' && !ipScope) return 'A bypass policy needs at least one IP address or range.';
  if (decision === 'allow' && !people && !rules.everyone) return 'Add emails, email domains, or a group to allow.';
  if (decision === 'deny' && !people && !ipScope && !rules.countries.length && !rules.everyone) return 'Add who this policy denies.';
  return null;
}

function localClock(now: Date, tz: string): { hour: number; day: number } {
  if (tz === 'UTC') return { hour: now.getUTCHours(), day: now.getUTCDay() };
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')?.value || '');
  return { hour, day };
}

function inSchedule(r: PolicyRules, now: Date): boolean {
  if (!r.hours && !r.days.length) return true;
  const { hour, day } = localClock(now, r.timezone);
  if (r.days.length && !r.days.includes(day)) return false;
  if (!r.hours) return true;
  const { start, end } = r.hours;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

function listItems(lists: ZtList[], ids: string[], kinds: ZtList['kind'][]): string[] {
  if (!ids.length) return [];
  return lists.filter((l) => ids.includes(l.id) && kinds.includes(l.kind)).flatMap((l) => l.items);
}

function inGroup(g: Group | undefined, email: string, domain: string) {
  return Boolean(g && (g.emails.includes(email) || g.domains.includes(domain)));
}

function personMatches(rules: PolicyRules, email: string, groups: Group[], lists: ZtList[], idpGroups: string[]): boolean {
  if (!email) return false;
  const domain = email.split('@')[1] || '';
  const group = (id: string) => groups.find((g) => g.id === id);
  if (rules.excludeEmails.includes(email) || rules.excludeDomains.includes(domain)) return false;
  if (rules.excludeGroups.some((id) => inGroup(group(id), email, domain))) return false;
  const excluded = listItems(lists, rules.excludeLists, ['email', 'domain']);
  if (excluded.includes(email) || excluded.includes(domain)) return false;
  if (rules.everyone) return true;
  if (rules.emails.includes(email) || rules.domains.includes(domain)) return true;
  if (rules.groups.some((id) => inGroup(group(id), email, domain))) return true;
  if (rules.idpGroups.some((g) => idpGroups.includes(g))) return true;
  const included = listItems(lists, rules.includeLists, ['email', 'domain']);
  return included.includes(email) || included.includes(domain);
}

function matches(policy: Policy, who: Identity, groups: Group[], lists: ZtList[]): boolean {
  const r = policy.rules;
  const email = (who.email || '').toLowerCase();
  const now = who.now || new Date();
  if (r.expiresAt && Date.parse(r.expiresAt) <= now.getTime()) return false;
  if (!inSchedule(r, now)) return false;
  const ipScoped = r.ips.length + r.ipLists.length > 0;
  if (ipScoped && !ipMatches(who.ip, [...r.ips, ...listItems(lists, r.ipLists, ['ip'])])) return false;
  const blockedIps = [...r.excludeIps, ...listItems(lists, r.excludeLists, ['ip'])];
  if (blockedIps.length && ipMatches(who.ip, blockedIps)) return false;
  const country = (who.country || '').toUpperCase();
  if (r.countries.length && !r.countries.includes(country)) return false;
  // An unknown country cannot prove it is outside an excluded list on an allow policy.
  if (r.excludeCountries.length && (r.excludeCountries.includes(country) || (!country && policy.decision !== 'deny'))) return false;
  if (policy.decision === 'bypass') return ipScoped;
  if (policy.decision === 'service') return Boolean(who.serviceTokenId && r.serviceTokens.includes(who.serviceTokenId));
  const idpGroups = who.idpGroups || [];
  if (policy.decision === 'deny') {
    if (!peopleCount(r) && !r.everyone) return ipScoped || r.countries.length > 0;
    return personMatches(r, email, groups, lists, idpGroups);
  }
  if (who.serviceTokenId) return false;
  if (r.requireMfa && !who.mfa) return false;
  if (r.methods.length && (!who.method || !r.methods.includes(who.method))) return false;
  if (r.requireDevice && !who.deviceApproved) return false;
  if (r.os.length && !r.os.includes(who.os || '')) return false;
  if (!personMatches(r, email, groups, lists, idpGroups)) return false;
  const domain = email.split('@')[1] || '';
  if (!r.requireGroups.every((id) => inGroup(groups.find((g) => g.id === id), email, domain))) return false;
  return r.requireIdpGroups.every((g) => idpGroups.includes(g));
}

/** Deny policies win. Otherwise the first matching policy in app order grants access. */
export function evaluateAccess(policies: Policy[], who: Identity, groups: Group[], lists: ZtList[] = []): Verdict {
  for (const policy of policies) {
    if (policy.decision === 'deny' && matches(policy, who, groups, lists)) {
      return { allowed: false, policyId: policy.id, policyName: policy.name, reason: `Denied by ${policy.name}` };
    }
  }
  let pending: Policy | null = null;
  for (const policy of policies) {
    if (policy.decision === 'deny' || !matches(policy, who, groups, lists)) continue;
    if (policy.decision === 'allow' && policy.rules.approval && !(who.approvals || []).includes(policy.id)) {
      pending ||= policy;
      continue;
    }
    return { allowed: true, policyId: policy.id, policyName: policy.name, reason: `Allowed by ${policy.name}` };
  }
  if (pending) {
    return { allowed: false, policyId: pending.id, policyName: pending.name, reason: `Approval required by ${pending.name}`, needsApproval: true };
  }
  return { allowed: false, policyId: null, policyName: '', reason: 'No policy allows this request' };
}

/** Whether an email could ever be allowed, used before sending a sign-in code. */
export function emailMaySignIn(policies: Policy[], email: string, groups: Group[], lists: ZtList[] = []): boolean {
  const e = email.toLowerCase();
  return policies.some((p) => p.decision === 'allow' && personMatches(p.rules, e, groups, lists, []));
}

export function parseGatewayMatch(input: unknown): GatewayMatch {
  const m = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
  return {
    ips: cleanIps(m.ips),
    paths: list(m.paths, 50).filter((p) => p.startsWith('/') && p.length <= 200),
    methods: list(m.methods, 10).map((s) => s.toUpperCase()).filter((s) => methods.has(s)),
    userAgents: list(m.userAgents, 50).map((s) => s.toLowerCase().slice(0, 100)),
    countries: cleanCountries(m.countries),
    ipLists: cleanIds(m.ipLists),
  };
}

export function gatewayRuleMatches(match: GatewayMatch, req: { ip: string; path: string; method: string; userAgent: string; country?: string }): boolean {
  const any = match.ips.length + match.paths.length + match.methods.length + match.userAgents.length + match.countries.length;
  if (!any) return false;
  if (match.ips.length && !ipMatches(req.ip, match.ips)) return false;
  if (match.paths.length && !match.paths.some((p) => req.path.startsWith(p))) return false;
  if (match.methods.length && !match.methods.includes(req.method.toUpperCase())) return false;
  if (match.userAgents.length && !match.userAgents.some((ua) => req.userAgent.toLowerCase().includes(ua))) return false;
  if (match.countries.length && !match.countries.includes((req.country || '').toUpperCase())) return false;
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

export function describeAgent(ua: string): { os: string; browser: string } {
  const os = /iPhone|iPad|iPod/i.test(ua) ? 'ios'
    : /Android/i.test(ua) ? 'android'
    : /CrOS/.test(ua) ? 'chromeos'
    : /Windows/i.test(ua) ? 'windows'
    : /Mac OS X|Macintosh/i.test(ua) ? 'macos'
    : /Linux/i.test(ua) ? 'linux'
    : '';
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Other';
  return { os, browser };
}
