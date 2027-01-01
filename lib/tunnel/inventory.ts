import { CONTACT } from '@/lib/contact';
import { PLATFORM_APEX } from '@/lib/platform/hosts';
import { CONNECTOR_LOOPBACK, isConnectorOriginHost } from '@/lib/tunnel/routes';

export const MIN_TUNNEL_NAME = 2;
export const MAX_TUNNEL_NAME = 63;
export const DEFAULT_TUNNEL_BASE_DOMAIN = `tunnel.${PLATFORM_APEX}`;
export const DEFAULT_FRP_PORT = 7000;
export const FRP_RELEASES_URL = 'https://github.com/fatedier/frp/releases';
export const TUNNEL_DOCS_PATH = '/vaulthost/tunnel';
export const TUNNEL_PORTAL_PATH = '/portal/cloud/tunnels';

export const TUNNEL_PROTOCOLS = ['http', 'https', 'tcp', 'udp'] as const;
export type TunnelProtocol = (typeof TUNNEL_PROTOCOLS)[number];

export const TUNNEL_STATUSES = ['online', 'offline', 'provisioning', 'error'] as const;
export type TunnelStatus = (typeof TUNNEL_STATUSES)[number];

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ParsedTarget = {
  target: string;
  localIp: string;
  localPort: number;
};

export type TunnelBackendCopy = {
  configured: boolean;
  reachable: boolean;
  title: string;
  detail: string;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeTunnelName(raw: string): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_TUNNEL_NAME || name.length > MAX_TUNNEL_NAME) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeSubdomain(raw: unknown, fallbackName: string): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return sanitizeTunnelName(fallbackName);
  }
  return sanitizeTunnelName(String(raw));
}

export function sanitizeProtocol(raw: unknown): TunnelProtocol | null {
  const value = String(raw || 'http').trim().toLowerCase();
  return (TUNNEL_PROTOCOLS as readonly string[]).includes(value) ? (value as TunnelProtocol) : null;
}

export function sanitizeTarget(raw: unknown): ParsedTarget | null {
  const input = String(raw || '').trim();
  if (!input || input.length > 240) return null;
  if (/[\0\r\n\t]/.test(input)) return null;

  if (/^\d{1,5}$/.test(input)) {
    const port = Number(input);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { target: `http://localhost:${port}`, localIp: CONNECTOR_LOOPBACK, localPort: port };
  }

  let url: URL;
  try {
    url = new URL(input.includes('://') ? input : `http://${input}`);
  } catch {
    return null;
  }

  if (url.username || url.password) return null;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) return null;
  if (!/^[a-zA-Z0-9._:-]+$/.test(host) && host !== '::1') return null;

  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  const localIp = host === 'localhost' || host === '::1' ? CONNECTOR_LOOPBACK : host;
  const target = `${url.protocol}//${host}${url.port ? `:${url.port}` : ''}${url.pathname === '/' ? '' : url.pathname}`;
  return { target, localIp, localPort: port };
}

export const DEFAULT_CONNECTOR_SERVICE = 'http://localhost:8080';

export function sanitizeConnectorOrigin(raw: unknown): ParsedTarget | null {
  const parsed = sanitizeTarget(raw);
  if (!parsed) return null;
  if (!isConnectorOriginHost(parsed.localIp)) return null;
  return parsed;
}

export function defaultConnectorOrigin(): ParsedTarget {
  return sanitizeConnectorOrigin(DEFAULT_CONNECTOR_SERVICE) as ParsedTarget;
}

export function parseConnectorService(raw: unknown): ParsedTarget | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  return sanitizeConnectorOrigin(input.replace(/^(tcp|udp):\/\//i, 'http://'));
}

export function connectorServiceUrl(target: string, localPort?: number | null, scheme: 'http' | 'https' | 'tcp' | 'udp' = 'http'): string {
  const parsed = sanitizeTarget(target) || (localPort ? sanitizeTarget(String(localPort)) : null) || defaultConnectorOrigin();
  const host = parsed.localIp === CONNECTOR_LOOPBACK || parsed.localIp === 'localhost' ? 'localhost' : parsed.localIp;
  const protocol = scheme === 'https' || scheme === 'tcp' || scheme === 'udp' ? scheme : 'http';
  return `${protocol}://${host}:${parsed.localPort}`;
}

export function connectorLocalTarget(port: unknown, host?: unknown): string | null {
  const parsedPort = Number(port);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) return null;
  const rawHost = String(host || '').trim() || 'localhost';
  const parsed = sanitizeConnectorOrigin(`${rawHost}:${parsedPort}`);
  return parsed?.target || null;
}

export function connectorOriginCopy(target: string, localPort?: number | null): string {
  const parsed = sanitizeTarget(target) || (localPort ? sanitizeTarget(String(localPort)) : null);
  if (!parsed) return 'local service on the connector';
  const shown = parsed.localIp === CONNECTOR_LOOPBACK || parsed.localIp === 'localhost' ? 'localhost' : parsed.localIp;
  return `${shown}:${parsed.localPort} on the connector`;
}

export function tokenPrefix(token: string): string {
  return token.slice(0, 8);
}

export function maskedToken(prefix?: string | null): string {
  const head = String(prefix || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  return head ? `${head}…` : 'Stored hashed';
}

export function isInternalHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  if (!value) return true;
  if (value === 'localhost' || value === 'frps' || value === 'frp' || value === 'host.docker.internal') return true;
  if (value.endsWith('.internal') || value.endsWith('.local')) return true;
  if (/^127\./.test(value) || /^10\./.test(value) || /^192\.168\./.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(value)) return true;
  return false;
}

type EnvMap = Record<string, string | undefined>;

export function tunnelBaseDomain(env: EnvMap = process.env): string {
  const raw = String(env.FRP_BASE_DOMAIN || '').trim().toLowerCase();
  if (raw && /^[a-z0-9.-]+$/.test(raw) && !isInternalHost(raw)) return raw.replace(/^\.+|\.+$/g, '');
  return DEFAULT_TUNNEL_BASE_DOMAIN;
}

export function publicHostname(subdomain: string, baseDomain = tunnelBaseDomain()): string {
  return `${subdomain}.${baseDomain}`;
}

export function publicTunnelUrl(protocol: TunnelProtocol, subdomain: string, baseDomain = tunnelBaseDomain(), remotePort?: number | null): string {
  const host = publicHostname(subdomain, baseDomain);
  if (protocol === 'tcp' || protocol === 'udp') {
    return remotePort ? `${host}:${remotePort}` : host;
  }
  return `https://${host}`;
}

export function connectorServerHost(env: EnvMap = process.env): string {
  const explicit = String(env.FRP_PUBLIC_HOST || '').trim().toLowerCase();
  if (explicit && !isInternalHost(explicit)) return explicit.replace(/^\[|\]$/g, '');

  const rawUrl = String(env.FRP_SERVER_URL || '').trim();
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl.includes('://') ? rawUrl : `http://${rawUrl}`);
      const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
      if (host && !isInternalHost(host)) return host;
    } catch {
      /* fall through to the documented public hostname */
    }
  }
  return tunnelBaseDomain(env);
}

export function connectorServerPort(env: EnvMap = process.env): number {
  const raw = Number(env.FRP_CLIENT_PORT || DEFAULT_FRP_PORT);
  if (!Number.isInteger(raw) || raw < 1 || raw > 65535) return DEFAULT_FRP_PORT;
  return raw;
}

export function generateFrpcConfig(opts: {
  name: string;
  protocol: TunnelProtocol;
  subdomain: string;
  localIp: string;
  localPort: number;
  token?: string | null;
  remotePort?: number | null;
  env?: EnvMap;
}): string {
  const env = opts.env || process.env;
  const tokenLine = opts.token ? opts.token : '<paste the token shown once at create>';
  const lines = [
    '[common]',
    `server_addr = ${connectorServerHost(env)}`,
    `server_port = ${connectorServerPort(env)}`,
    `token = ${tokenLine}`,
    '',
    `[${opts.name}]`,
    `type = ${opts.protocol}`,
    `local_ip = ${opts.localIp}`,
    `local_port = ${opts.localPort}`,
  ];
  if (opts.protocol === 'http' || opts.protocol === 'https') {
    lines.push(`subdomain = ${opts.subdomain}`);
  } else if (opts.remotePort) {
    lines.push(`remote_port = ${opts.remotePort}`);
  }
  return `${lines.join('\n')}\n`;
}

export function normalizeStoredStatus(raw: unknown): TunnelStatus {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'connected' || value === 'online' || value === 'active') return 'online';
  if (value === 'disconnected' || value === 'offline') return 'offline';
  if (value === 'error') return 'error';
  return 'provisioning';
}

export function observedStatus(opts: {
  stored: unknown;
  name: string;
  subdomain?: string | null;
  ingressConfigured: boolean;
  ingressReachable: boolean;
  onlineNames: Set<string>;
}): TunnelStatus {
  const stored = normalizeStoredStatus(opts.stored);
  if (stored === 'error') return 'error';
  if (opts.ingressReachable) {
    if (opts.onlineNames.has(opts.name) || (opts.subdomain && opts.onlineNames.has(opts.subdomain))) {
      return 'online';
    }
    return 'offline';
  }
  if (!opts.ingressConfigured) return 'provisioning';
  return stored === 'online' ? 'offline' : stored === 'offline' ? 'offline' : 'provisioning';
}

export function statusLabel(status: TunnelStatus, ingressConfigured: boolean, ingressReachable: boolean): string {
  if (status === 'online') return 'Connector registered';
  if (status === 'error') return 'Error';
  if (status === 'offline') return 'Connector not registered';
  if (!ingressConfigured) return 'Inventory only';
  if (!ingressReachable) return 'Ingress unreachable';
  return 'Waiting for connector';
}

export function backendCopy(configured: boolean, reachable: boolean): TunnelBackendCopy {
  if (configured && reachable) {
    return {
      configured: true,
      reachable: true,
      title: 'FRP ingress answered a status probe',
      detail:
        'Tunnel records and hashed tokens belong to this signed-in account. A hostname carries traffic only after your frpc connector registers with this ingress. This is not a live global PoP fleet.',
    };
  }
  if (configured && !reachable) {
    return {
      configured: true,
      reachable: false,
      title: 'FRP ingress is configured but not reachable',
      detail:
        'Tunnel inventory can still be created. Connector status stays unconfirmed until the ingress admin endpoint answers. Do not treat planned hostnames as live until a connector is registered.',
    };
  }
  return {
    configured: false,
    reachable: false,
    title: 'Private tunnel relay is available',
    detail:
      'Create a named tunnel, run the VaultHost connector on the origin machine, and open the public URL on this deployment. The connector reaches localhost on that machine. Public visitors never connect to the origin IP.',
  };
}

export function connectorInstallSteps(opts: {
  configured: boolean;
  reachable: boolean;
}): string[] {
  const docs = `${CONTACT.website.main}${TUNNEL_DOCS_PATH}`;
  if (!opts.configured) {
    return [
      'Create a named tunnel on this desk and copy the connector token when it is shown. The token is hashed after that.',
      'On the origin machine, run the VaultHost connector next to the local service such as http://localhost:8080. Install commands cover Linux, Linux user, macOS, Windows, FreeBSD, Docker, and Kubernetes. The connector makes outbound HTTPS only. No inbound port is opened.',
      'Wait until the tunnel is Healthy, then open the public URL /t/<name>/ on this deployment. Path routes and customer hostnames can point at other local services on the same connector.',
      `Product notes: ${docs}. Desk: ${CONTACT.website.main}${TUNNEL_PORTAL_PATH}. Help: ${CONTACT.email.support}.`,
    ];
  }
  const steps = [
    `Download the frp client from ${FRP_RELEASES_URL} and keep frpc on the machine that hosts the local service.`,
    'Copy the token when it is shown. It is hashed after that and is not shown in full again.',
    'Save the generated frpc.toml on that machine, then run: frpc -c frpc.toml',
    `Product notes: ${docs}. Desk: ${CONTACT.website.main}${TUNNEL_PORTAL_PATH}. Help: ${CONTACT.email.support}.`,
  ];
  if (!opts.reachable) {
    steps.unshift(
      'The configured FRP ingress did not answer a status probe. Start the connector only after ops confirms the ingress process is running.'
    );
  }
  return steps;
}

export function parseProxyNames(payload: unknown): string[] {
  const names: string[] = [];
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.proxies)
      ? root?.proxies
      : Array.isArray(root?.proxy)
        ? root?.proxy
        : [];
  for (const item of list || []) {
    if (!item || typeof item !== 'object') continue;
    const name = String((item as { name?: unknown }).name || '').trim();
    if (name) names.push(name);
  }
  return names;
}
