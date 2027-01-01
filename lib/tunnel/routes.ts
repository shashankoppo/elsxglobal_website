/** Named services reachable through one tunnel connector. Client-safe. */

export type TunnelRoute = { name: string; host: string; port: number; path?: string; hostname?: string };

export const MAX_TUNNEL_ROUTES = 20;
export const CONNECTOR_LOOPBACK = '127.0.0.1';

const PUBLIC_HOSTNAME_RE =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

const PLATFORM_HOSTS = new Set(['elsxglobal.com', 'www.elsxglobal.com', 'localhost', '127.0.0.1', '0.0.0.0']);

export function parsePublicHostname(raw: unknown): string | null {
  const host = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  if (!host || host.length < 4 || host.length > 253) return null;
  if (PLATFORM_HOSTS.has(host) || host.endsWith('.elsxglobal.com') || host.endsWith('.localhost')) return null;
  if (!PUBLIC_HOSTNAME_RE.test(host)) return null;
  return host;
}

export function isPublicRoute(route: TunnelRoute): boolean {
  return Boolean(route.path || route.hostname);
}

export function routeMatchKey(route: TunnelRoute): string {
  return `${route.hostname || ''} ${route.path || '/'}`;
}

export function isLoopbackHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  return value === 'localhost' || value === '::1' || /^127(?:\.\d{1,3}){3}$/.test(value);
}

function ipv4Octets(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => Number(part));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return null;
  return octets as [number, number, number, number];
}

export function isPrivateLanHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  if (!value) return false;
  if (value.endsWith('.local') && /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(value)) return true;
  if (!value.includes('.') && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)) return true;
  const octets = ipv4Octets(value);
  if (!octets) return false;
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/** Hosts the connector may open from the origin machine. */
export function isConnectorOriginHost(host: string): boolean {
  return isLoopbackHost(host) || isPrivateLanHost(host);
}

export function normalizeConnectorHost(host: string): string | null {
  const value = host.trim().toLowerCase();
  if (!value) return CONNECTOR_LOOPBACK;
  if (!isConnectorOriginHost(value)) return null;
  return isLoopbackHost(value) ? CONNECTOR_LOOPBACK : value;
}

export function connectorServiceLabel(host: string, port: number): string {
  const normalized = normalizeConnectorHost(host) || CONNECTOR_LOOPBACK;
  const shown = normalized === CONNECTOR_LOOPBACK ? 'localhost' : normalized;
  return `${shown}:${port}`;
}

export function parseRoute(input: unknown): TunnelRoute | null {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const name = String(r.name || '').trim().toLowerCase();
  const host = normalizeConnectorHost(String(r.host || ''));
  const port = Number(r.port);
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name) || name === 'default') return null;
  if (!host) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const pathRaw = String(r.path || '').trim();
  const path = pathRaw && pathRaw !== '/' ? pathRaw : undefined;
  if (path && (!path.startsWith('/') || path.includes('..') || path.length > 80 || !/^\/[a-zA-Z0-9._~/-]*$/.test(path))) {
    return null;
  }
  const hostnameRaw = String(r.hostname || '').trim();
  const hostname = hostnameRaw ? parsePublicHostname(hostnameRaw) : null;
  if (hostnameRaw && !hostname) return null;
  const route: TunnelRoute = { name, host, port };
  if (path) route.path = path;
  if (hostname) route.hostname = hostname;
  return route;
}

export function readRoutes(input: unknown): TunnelRoute[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const matchKeys = new Set<string>();
  const out: TunnelRoute[] = [];
  for (const raw of input) {
    const route = parseRoute(raw);
    if (!route || seen.has(route.name)) continue;
    if (isPublicRoute(route)) {
      const key = routeMatchKey(route);
      if (matchKeys.has(key)) continue;
      matchKeys.add(key);
    }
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
