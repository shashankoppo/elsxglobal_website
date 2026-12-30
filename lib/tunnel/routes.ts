/** Named services reachable through one tunnel connector. Client-safe. */

export type TunnelRoute = { name: string; host: string; port: number; path?: string };

export const MAX_TUNNEL_ROUTES = 20;

export function parseRoute(input: unknown): TunnelRoute | null {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const name = String(r.name || '').trim().toLowerCase();
  const host = String(r.host || '').trim().toLowerCase();
  const port = Number(r.port);
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name) || name === 'default') return null;
  if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const pathRaw = String(r.path || '').trim();
  const path = pathRaw && pathRaw !== '/' ? pathRaw : undefined;
  if (path && (!path.startsWith('/') || path.includes('..') || path.length > 80 || !/^\/[a-zA-Z0-9._~/-]*$/.test(path))) {
    return null;
  }
  return path ? { name, host, port, path } : { name, host, port };
}

export function readRoutes(input: unknown): TunnelRoute[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: TunnelRoute[] = [];
  for (const raw of input) {
    const route = parseRoute(raw);
    if (!route || seen.has(route.name)) continue;
    seen.add(route.name);
    out.push(route);
    if (out.length >= MAX_TUNNEL_ROUTES) break;
  }
  return out;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
