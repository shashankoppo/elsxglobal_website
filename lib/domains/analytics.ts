/**
 * Client-safe domain analytics and DNS helpers shared by the portal, admin, and API.
 * Every figure is derived from recorded services and operations.
 */

import { daysUntil, listDomainTlds, tldForDomain } from '@/lib/domains/catalog';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';

export type AnalyticsDomain = {
  id: string;
  domain: string | null;
  lifecycle: DomainLifecycle;
  expires: string | null;
  createdAt: string | null;
  locked: boolean | null;
  privacy: boolean | null;
  autoRenew: boolean | null;
  nameservers: string[];
  checkedAt: string | null;
  renewalPaise: number;
  tags?: string[];
};

export type AnalyticsOperation = { operation: string; status: string; created_at?: string | Date | null; actor?: string | null };

export type Bucket = { key: string; count: number; paise: number };

export type DomainAnalytics = {
  total: number;
  lifecycle: Bucket[];
  extensions: Bucket[];
  nameservers: Bucket[];
  tags: Bucket[];
  expiry: Bucket[];
  security: { locked: number; private: number; autoRenew: number; known: number };
  sync: { fresh: number; stale: number; never: number };
  growth: Array<{ month: string; added: number; total: number }>;
  activity: Array<{ day: string; ok: number; failed: number }>;
  operations: Array<{ operation: string; total: number; failed: number }>;
  actors: Bucket[];
  successRate: number | null;
};

function tally<T>(items: T[], key: (item: T) => string | string[] | null, paise: (item: T) => number = () => 0): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const item of items) {
    const raw = key(item);
    for (const k of Array.isArray(raw) ? raw : raw ? [raw] : []) {
      const bucket = map.get(k) || { key: k, count: 0, paise: 0 };
      bucket.count += 1;
      bucket.paise += paise(item);
      map.set(k, bucket);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export function nameserverProvider(hosts: string[]): string {
  const first = (hosts[0] || '').toLowerCase().replace(/\.$/, '');
  if (!first) return 'Not recorded';
  const parts = first.split('.');
  const base = parts.slice(-2).join('.');
  return base === 'dnsowl.com' ? 'Default registrar DNS' : base;
}

export function usesDefaultDns(hosts: string[]): boolean {
  return hosts.length > 0 && hosts.every((h) => h.toLowerCase().endsWith('.dnsowl.com'));
}

const EXPIRY_BANDS: Array<[string, number]> = [['Expired', -1], ['0–30 days', 30], ['31–90 days', 90], ['91–180 days', 180], ['181–365 days', 365], ['Over a year', Infinity]];

export function buildDomainAnalytics(domains: AnalyticsDomain[], operations: AnalyticsOperation[] = [], now = Date.now()): DomainAnalytics {
  const catalog = listDomainTlds();
  const price = (d: AnalyticsDomain) => d.renewalPaise || 0;
  const known = domains.filter((d) => d.locked != null);

  const expiry = [...EXPIRY_BANDS.map(([key]) => ({ key, count: 0, paise: 0 })), { key: 'Unknown', count: 0, paise: 0 }];
  for (const d of domains) {
    const days = daysUntil(d.expires, now);
    const index = days == null ? EXPIRY_BANDS.length : EXPIRY_BANDS.findIndex(([, max]) => days <= max);
    expiry[index].count += 1;
    expiry[index].paise += price(d);
  }

  let fresh = 0;
  let stale = 0;
  let never = 0;
  for (const d of domains) {
    const at = d.checkedAt ? Date.parse(d.checkedAt) : NaN;
    if (Number.isNaN(at)) never += 1;
    else if (now - at <= 2 * 86_400_000) fresh += 1;
    else stale += 1;
  }

  const start = new Date(now);
  const created = domains.map((d) => (d.createdAt ? new Date(d.createdAt).toISOString().slice(0, 7) : '')).filter(Boolean);
  const growth: DomainAnalytics['growth'] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    growth.push({ month, added: created.filter((m) => m === month).length, total: created.filter((m) => m <= month).length });
  }

  const ops = operations.filter((op) => op.status !== 'started' && op.created_at);
  const activity = Array.from({ length: 30 }, (_, i) => ({ day: new Date(now - (29 - i) * 86_400_000).toISOString().slice(0, 10), ok: 0, failed: 0 }));
  const byDay = new Map(activity.map((row) => [row.day, row]));
  const opMap = new Map<string, { operation: string; total: number; failed: number }>();
  let done = 0;
  let failed = 0;
  for (const op of ops) {
    const isFail = op.status === 'failed';
    const day = byDay.get(new Date(op.created_at!).toISOString().slice(0, 10));
    if (day) day[isFail ? 'failed' : 'ok'] += 1;
    const row = opMap.get(op.operation) || { operation: op.operation, total: 0, failed: 0 };
    row.total += 1;
    if (isFail) row.failed += 1;
    opMap.set(op.operation, row);
    if (isFail) failed += 1;
    if (op.status === 'completed') done += 1;
  }

  return {
    total: domains.length,
    lifecycle: tally(domains, (d) => d.lifecycle, price),
    extensions: tally(domains, (d) => tldForDomain(d.domain || '', catalog)?.tld || 'Other', price),
    nameservers: tally(domains, (d) => nameserverProvider(d.nameservers)),
    tags: tally(domains, (d) => d.tags || [], price),
    expiry,
    security: {
      known: known.length,
      locked: known.filter((d) => d.locked).length,
      private: known.filter((d) => d.privacy).length,
      autoRenew: domains.filter((d) => d.autoRenew).length,
    },
    sync: { fresh, stale, never },
    growth,
    activity,
    operations: Array.from(opMap.values()).sort((a, b) => b.total - a.total),
    actors: tally(ops, (op) => op.actor || 'system'),
    successRate: done + failed ? Math.round((done / (done + failed)) * 1000) / 10 : null,
  };
}

export type ZoneRecord = { type: string; host: string; value: string; ttl: number; distance?: number };

export function relativeHost(host: string, domain: string): string {
  const h = host.trim().toLowerCase().replace(/\.$/, '');
  if (!h || h === '@' || h === domain) return '@';
  return h.endsWith(`.${domain}`) ? h.slice(0, -(domain.length + 1)) : h;
}

export function toZoneFile(domain: string, records: ZoneRecord[]): string {
  const lines = [`$ORIGIN ${domain}.`];
  for (const r of records) {
    const value = r.type === 'TXT' ? `"${r.value.replace(/"/g, '\\"')}"` : r.type === 'MX' ? `${r.distance ?? 10} ${r.value}` : r.value;
    lines.push(`${relativeHost(r.host, domain)}\t${r.ttl || 7207}\tIN\t${r.type}\t${value}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Parses a simple BIND-style zone file. Unsupported lines are reported back. */
export function parseZoneFile(domain: string, source: string): { records: ZoneRecord[]; skipped: string[] } {
  const records: ZoneRecord[] = [];
  const skipped: string[] = [];
  let defaultTtl = 7207;
  let lastHost = '@';
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.replace(/^\s*;.*$/, '').trim();
    if (!line) continue;
    const ttlDirective = line.match(/^\$TTL\s+(\d+)/i);
    if (ttlDirective) { defaultTtl = Number(ttlDirective[1]); continue; }
    if (line.startsWith('$')) continue;
    const m = line.match(/^(?:(\S+)\s+)?(?:(\d+)\s+)?(?:IN\s+)?(?:(\d+)\s+)?(A|AAAA|CNAME|MX|TXT|SRV|CAA)\s+(.+)$/i);
    if (!m) { skipped.push(line); continue; }
    const host = /^\s/.test(raw) || !m[1] ? lastHost : relativeHost(m[1], domain);
    lastHost = host;
    const type = m[4].toUpperCase();
    let value = m[5].trim();
    let distance: number | undefined;
    if (type === 'MX') {
      const mx = value.match(/^(\d+)\s+(\S+)/);
      if (!mx) { skipped.push(line); continue; }
      distance = Number(mx[1]);
      value = mx[2];
    }
    if (type === 'TXT') value = value.replace(/^"|"$/g, '').replace(/\\"|"\s+"/g, (s) => (s === '\\"' ? '"' : ''));
    if (type === 'CNAME' || type === 'MX') value = value.replace(/\.$/, '');
    records.push({ type, host, value, ttl: Number(m[2] || m[3]) || defaultTtl, distance });
  }
  return { records, skipped };
}

export function recordKey(domain: string, r: ZoneRecord): string {
  return `${r.type.toUpperCase()}|${relativeHost(r.host, domain)}|${r.value.trim().toLowerCase().replace(/\.$/, '')}`;
}

export const DNS_PRESETS: Array<{ id: string; name: string; hint: string; records: ZoneRecord[] }> = [
  { id: 'no-mail', name: 'Block email spoofing', hint: 'For domains that never send email.', records: [
    { type: 'TXT', host: '@', value: 'v=spf1 -all', ttl: 3600 },
    { type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=reject;', ttl: 3600 },
  ] },
  { id: 'dmarc-monitor', name: 'DMARC monitoring', hint: 'Start collecting DMARC reports without blocking mail.', records: [
    { type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=none;', ttl: 3600 },
  ] },
  { id: 'www', name: 'Point www to root', hint: 'Alias www to the root domain.', records: [
    { type: 'CNAME', host: 'www', value: '{domain}', ttl: 3600 },
  ] },
  { id: 'caa-letsencrypt', name: "Allow Let's Encrypt certificates", hint: 'Limit certificate issuance to Let’s Encrypt.', records: [
    { type: 'CAA', host: '@', value: '0 issue letsencrypt.org', ttl: 3600 },
  ] },
];

export function expandPreset(domain: string, records: ZoneRecord[]): ZoneRecord[] {
  return records.map((r) => ({ ...r, host: relativeHost(r.host, domain), value: r.value.split('{domain}').join(domain) }));
}

export function csvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

export const DOMAIN_OPERATION_LABELS: Record<string, string> = {
  sync: 'Synced details',
  drift: 'Registrar change detected',
  lock: 'Locked domain',
  unlock: 'Unlocked domain',
  nameservers: 'Changed nameservers',
  'email-auth-code': 'Requested transfer code',
  'privacy-on': 'Enabled privacy',
  'privacy-off': 'Disabled privacy',
  'dns-add': 'Added DNS record',
  'dns-update': 'Updated DNS record',
  'dns-delete': 'Deleted DNS record',
  'dns-import': 'Imported DNS records',
  'dns-bulk-delete': 'Deleted DNS records',
  'dnssec-add': 'Added DNSSEC record',
  'dnssec-delete': 'Removed DNSSEC record',
  'glue-save': 'Saved child nameserver',
  'glue-delete': 'Removed child nameserver',
  'forward-set': 'Set URL forwarding',
  'forward-delete': 'Removed URL forwarding',
  'email-forward-save': 'Saved email forward',
  'email-forward-delete': 'Removed email forward',
  'transfer-request': 'Transfer request',
  'transfer-resend': 'Resent transfer email',
  'transfer-resubmit': 'Resubmitted transfer',
  'transfer-code': 'Updated transfer code',
  'staff-freeze': 'Paused by staff',
  'staff-unfreeze': 'Resumed by staff',
  renew: 'Renewed domain',
  register: 'Registered domain',
  'staff-record': 'Registration recorded by staff',
  'staff-import': 'Linked from registrar account',
  'staff-move': 'Moved to another account',
  'staff-remind': 'Renewal reminder sent',
  'auto-renew-on': 'Renewal billing turned on',
  'auto-renew-off': 'Renewal billing turned off',
  'staff-billing-date': 'Billing date changed',
};

export const operationLabel = (op: string) => DOMAIN_OPERATION_LABELS[op] || op;
