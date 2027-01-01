/** Client-safe published origin for tunnel public URLs. Never a loopback address. */

import {
  isLoopbackOrigin,
  publishedSiteOrigin,
} from '@/lib/platform/publicSite';

export function isLoopbackSiteOrigin(origin: string): boolean {
  return isLoopbackOrigin(origin);
}

export function publishedTunnelOrigin(env: Record<string, string | undefined> = process.env): string {
  return publishedSiteOrigin(env);
}

export function publishedTunnelUrl(name: string, env?: Record<string, string | undefined>): string {
  return `${publishedTunnelOrigin(env)}/t/${encodeURIComponent(name)}/`;
}

export function tunnelOpenPath(name: string): string {
  return `/t/${encodeURIComponent(name)}/`;
}
