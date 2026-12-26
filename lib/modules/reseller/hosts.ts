/**
 * Hostname helpers for reseller custom domains. Edge-safe: no Node APIs.
 */

const PLATFORM_HOSTS = new Set([
  'elsxglobal.com',
  'www.elsxglobal.com',
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
]);

export function bareHostname(hostHeader: string | null | undefined): string {
  const raw = String(hostHeader || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase() || '';
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    return end > 0 ? raw.slice(1, end) : raw;
  }
  return raw.split(':')[0] || '';
}

export function isPlatformHostname(hostHeader: string | null | undefined): boolean {
  const host = bareHostname(hostHeader);
  if (!host) return true;
  if (PLATFORM_HOSTS.has(host)) return true;
  if (host.endsWith('.elsxglobal.com')) return true;
  if (host.endsWith('.localhost')) return true;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (site) {
    try {
      const siteHost = new URL(site).hostname.toLowerCase();
      if (siteHost && (host === siteHost || host === `www.${siteHost}` || siteHost === `www.${host}`)) {
        return true;
      }
    } catch {
      /* ignore malformed SITE_URL */
    }
  }
  return false;
}

export function normalizeCustomDomain(raw: string): string {
  return bareHostname(raw.replace(/^https?:\/\//i, '').split('/')[0] || '');
}

export function assertCustomDomain(raw: string): string {
  const host = normalizeCustomDomain(raw);
  if (!host || host.length < 4 || host.length > 253) {
    throw new Error('Enter a hostname such as www.yourbrand.com');
  }
  if (isPlatformHostname(host)) {
    throw new Error('That hostname belongs to the platform. Use your own domain.');
  }
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    throw new Error('Hostname must be a valid DNS name');
  }
  return host;
}

export const DOMAIN_TXT_PREFIX = '_vaulthost-site';
export const DOMAIN_CNAME_TARGET = 'www.elsxglobal.com';
