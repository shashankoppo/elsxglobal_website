/** Client-safe hostname, CNAME, and ingress-config copy for the tunnel desk. */

import { CONTACT } from '@/lib/contact';
import { connectorServiceUrl } from '@/lib/tunnel/inventory';
import { publishedTunnelOrigin } from '@/lib/tunnel/publicOrigin';
import { isPublicRoute, parsePublicHostname, type TunnelRoute } from '@/lib/tunnel/routes';

export function tunnelCnameTarget(env: Record<string, string | undefined> = process.env): string {
  try {
    return new URL(publishedTunnelOrigin(env)).hostname;
  } catch {
    return new URL(CONTACT.website.main).hostname;
  }
}

export function publicHostnameUrl(hostname: string, path = '/'): string {
  const host = parsePublicHostname(hostname);
  if (!host) return '';
  const suffix = path && path !== '/' ? path : '/';
  return `https://${host}${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
}

export function ingressConfig(input: {
  name: string;
  publicUrl: string;
  target: string;
  protocol?: string;
  routes: TunnelRoute[];
}): string {
  const scheme = input.protocol === 'https' ? 'https' : 'http';
  const fallback = connectorServiceUrl(input.target, null, scheme);
  const ingress = [
    ...input.routes.filter(isPublicRoute).map((route) => ({
      ...(route.hostname ? { hostname: route.hostname } : {}),
      ...(route.path ? { path: route.path } : {}),
      service: connectorServiceUrl(`${route.host}:${route.port}`, route.port, scheme),
    })),
    { service: fallback },
  ];
  return `${JSON.stringify({ tunnel: input.name, publicUrl: input.publicUrl, ingress }, null, 2)}\n`;
}
