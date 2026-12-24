/**
 * FRP ingress probe. Runs only when FRP_SERVER_URL is set.
 * Does not default to localhost and does not invent a live connector fleet.
 */

import { parseProxyNames } from '@/lib/tunnel/inventory';

export type TunnelIngressProbe = {
  configured: boolean;
  reachable: boolean;
  onlineNames: Set<string>;
};

export async function probeTunnelIngress(
  env: Record<string, string | undefined> = process.env,
): Promise<TunnelIngressProbe> {
  const base = String(env.FRP_SERVER_URL || '').trim();
  if (!base) return { configured: false, reachable: false, onlineNames: new Set() };

  const token = String(env.FRP_SERVER_TOKEN || '').trim();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) {
    const credentials = token.includes(':') ? token : `admin:${token}`;
    headers.Authorization = `Basic ${Buffer.from(credentials).toString('base64')}`;
    headers['X-FRP-Token'] = token;
  }

  const names = new Set<string>();
  const root = base.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    for (const path of ['/api/proxy/http', '/api/proxy/https', '/api/proxy/tcp', '/api/proxy/udp']) {
      const res = await fetch(`${root}${path}`, { headers, signal: controller.signal });
      if (!res.ok) {
        if (path === '/api/proxy/http') {
          return { configured: true, reachable: false, onlineNames: names };
        }
        continue;
      }
      const payload = await res.json().catch(() => null);
      for (const name of parseProxyNames(payload)) names.add(name);
    }
    return { configured: true, reachable: true, onlineNames: names };
  } catch {
    return { configured: true, reachable: false, onlineNames: names };
  } finally {
    clearTimeout(timer);
  }
}
