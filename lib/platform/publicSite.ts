/** Published site origin. Customer-facing URLs never use a loopback address. */

import { CONTACT } from '@/lib/contact';

export function isLoopbackOrigin(origin: string): boolean {
  try {
    const host = new URL(origin.includes('://') ? origin : `http://${origin}`).hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.localhost')
    );
  } catch {
    return true;
  }
}

export function publishedSiteOrigin(env: Record<string, string | undefined> = process.env): string {
  const configured = String(env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured && !isLoopbackOrigin(configured)) return configured;
  return CONTACT.website.main.replace(/\/+$/, '');
}

export function publishedSiteHostname(env: Record<string, string | undefined> = process.env): string {
  try {
    return new URL(publishedSiteOrigin(env)).hostname.toLowerCase();
  } catch {
    return 'www.elsxglobal.com';
  }
}

export function publishedAbsoluteUrl(path: string, env?: Record<string, string | undefined>): string {
  const base = publishedSiteOrigin(env);
  if (!path) return base;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Use the current host when it is already public; otherwise the published site. */
export function publishedBrowserOrigin(currentOrigin: string, env?: Record<string, string | undefined>): string {
  const current = String(currentOrigin || '').trim().replace(/\/+$/, '');
  if (current && !isLoopbackOrigin(current)) return current;
  return publishedSiteOrigin(env);
}

/** Origin this process is configured for. Local harness may still be loopback. */
export function deploymentSiteOrigin(env: Record<string, string | undefined> = process.env): string {
  const configured = String(env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return publishedSiteOrigin(env);
}

/** Checkout and Auth return URLs. Production never returns a loopback address. */
export function checkoutReturnOrigin(env: Record<string, string | undefined> = process.env): string {
  const configured = String(env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured && isLoopbackOrigin(configured) && env.NODE_ENV !== 'production') return configured;
  return publishedSiteOrigin(env);
}

export function isLoopbackAddress(value: string): boolean {
  const host = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

/** Public IPv4/IPv6 only. Loopback and RFC1918 addresses are not shown as a public host. */
export function customerFacingIp(value: unknown): string | null {
  const host = typeof value === 'string' ? value.trim() : '';
  if (!host || host === 'Unassigned' || isLoopbackAddress(host)) return null;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [x, y] = [Number(ipv4[1]), Number(ipv4[2])];
    if (x === 10 || x === 127 || (x === 192 && y === 168) || (x === 172 && y >= 16 && y <= 31) || (x === 169 && y === 254) || x === 0) {
      return null;
    }
  }
  if (host.includes(':') && (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd'))) {
    return null;
  }
  return host;
}
