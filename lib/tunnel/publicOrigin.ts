/** Client-safe published origin for tunnel public URLs. Never a loopback address. */

import { CONTACT } from '@/lib/contact';

export function isLoopbackSiteOrigin(origin: string): boolean {
  try {
    const host = new URL(origin.includes('://') ? origin : `http://${origin}`).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1' || host.endsWith('.localhost');
  } catch {
    return true;
  }
}

export function publishedTunnelOrigin(env: Record<string, string | undefined> = process.env): string {
  const configured = String(env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured && !isLoopbackSiteOrigin(configured)) return configured;
  return CONTACT.website.main.replace(/\/+$/, '');
}

export function publishedTunnelUrl(name: string, env?: Record<string, string | undefined>): string {
  return `${publishedTunnelOrigin(env)}/t/${encodeURIComponent(name)}/`;
}

export function tunnelOpenPath(name: string): string {
  return `/t/${encodeURIComponent(name)}/`;
}
