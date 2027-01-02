export const DNS_RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA', 'PTR'] as const;
export type DnsRecordType = (typeof DNS_RECORD_TYPES)[number];

const TYPE_SET = new Set<string>(DNS_RECORD_TYPES);
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6_RE = /^[0-9a-f:]+$/i;

function isHostname(value: string): boolean {
  const host = value.replace(/\.$/, '').toLowerCase();
  if (!host || host.length > 253) return false;
  const labels = host.split('.');
  return labels.every(
    (label) => label.length >= 1 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
  );
}

export function sanitizeZoneDomain(raw: string): string | null {
  const domain = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
  if (!domain || domain.length > 253 || domain.includes('..') || !isHostname(domain)) {
    return null;
  }
  if (!domain.includes('.')) return null;
  return domain;
}

export function sanitizeRecordType(raw: string): DnsRecordType | null {
  const type = String(raw || '').trim().toUpperCase();
  return TYPE_SET.has(type) ? (type as DnsRecordType) : null;
}

export function sanitizeRecordName(raw: string, zoneDomain: string): string | null {
  const zone = sanitizeZoneDomain(zoneDomain);
  if (!zone) return null;
  let name = String(raw || '').trim().toLowerCase().replace(/\.$/, '');
  if (!name || name === '@') return '@';
  if (name === zone) return '@';
  if (name.endsWith(`.${zone}`)) name = name.slice(0, -(zone.length + 1));
  if (!name || name.length > 253 || name.includes('..')) return null;
  if (name === '*') return '*';
  if (name.startsWith('*.')) {
    const rest = name.slice(2);
    if (!rest || rest.includes('*') || !isHostname(rest)) return null;
    return name;
  }
  if (name.includes('*')) return null;
  if (!isHostname(name)) return null;
  return name;
}

export function sanitizeTtl(raw: unknown, fallback = 300): number | null {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const ttl = Number(raw);
  if (!Number.isFinite(ttl)) return null;
  const value = Math.floor(ttl);
  if (value < 60 || value > 86400) return null;
  return value;
}

export function sanitizePriority(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const prio = Math.floor(value);
  if (prio < 0 || prio > 65535) return null;
  return prio;
}

function isIpv4(value: string): boolean {
  return IPV4_RE.test(value);
}

function isIpv6(value: string): boolean {
  if (!value.includes(':') || !IPV6_RE.test(value)) return false;
  const parts = value.split(':');
  return parts.length >= 3 && parts.length <= 8;
}

function isRecordHostname(value: string): boolean {
  return isHostname(value.replace(/\.$/, ''));
}

export function validateRecordContent(
  type: DnsRecordType,
  raw: string,
  priority?: number | null
): { content: string; priority: number | null } | { error: string } {
  const content = String(raw || '').trim();
  if (!content) return { error: 'Record content is required.' };
  if (content.length > 2048) return { error: 'Record content is too long.' };

  if (type === 'A') {
    if (!isIpv4(content)) return { error: 'A records need an IPv4 address.' };
    return { content, priority: null };
  }
  if (type === 'AAAA') {
    if (!isIpv6(content)) return { error: 'AAAA records need an IPv6 address.' };
    return { content, priority: null };
  }
  if (type === 'CNAME' || type === 'NS' || type === 'PTR') {
    if (!isRecordHostname(content)) return { error: `${type} records need a hostname.` };
    return { content: content.replace(/\.$/, '').toLowerCase(), priority: null };
  }
  if (type === 'MX') {
    const host = content.replace(/\.$/, '').toLowerCase();
    if (!isRecordHostname(host)) return { error: 'MX records need a mail hostname.' };
    const prio = priority ?? 10;
    if (prio < 0 || prio > 65535) return { error: 'MX priority must be between 0 and 65535.' };
    return { content: host, priority: prio };
  }
  if (type === 'TXT') {
    return { content, priority: null };
  }
  if (type === 'CAA') {
    if (!/^\d+\s+(issue|issuewild|iodef)\s+\S+/i.test(content)) {
      return { error: 'CAA records look like: 0 issue "letsencrypt.org".' };
    }
    return { content, priority: null };
  }
  if (type === 'SRV') {
    const parts = content.split(/\s+/);
    if (parts.length < 3) return { error: 'SRV records need weight, port, and target.' };
    return { content, priority: priority ?? 0 };
  }
  return { error: 'Unsupported record type.' };
}

export function fqdnForRecord(name: string, zoneDomain: string): string {
  if (!name || name === '@') return zoneDomain;
  if (name.endsWith(`.${zoneDomain}`) || name === zoneDomain) return name;
  return `${name}.${zoneDomain}`;
}

export const DEFAULT_DNS_NAMESERVERS = ['ns1.vaulthost.cloud', 'ns2.vaulthost.cloud'] as const;

export function normalizeNameserverList(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(',')
        .map((value) => value.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of source) {
    const host = String(value || '')
      .trim()
      .replace(/\.$/, '')
      .toLowerCase();
    if (!host || !isHostname(host) || seen.has(host)) continue;
    seen.add(host);
    out.push(host);
  }
  return out;
}

export function inventoryNameservers(zoneNameservers?: string[] | null): string[] {
  const stored = normalizeNameserverList(zoneNameservers);
  if (stored.length > 0) return stored;
  const fromEnv = normalizeNameserverList(process.env.DNS_NAMESERVERS || '');
  if (fromEnv.length > 0) return fromEnv;
  return [...DEFAULT_DNS_NAMESERVERS];
}
