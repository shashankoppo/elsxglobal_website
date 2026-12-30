/**
 * Staff VaultTunnels operator helpers — inventory mapping only.
 * Never returns plaintext tokens, token hashes, frpc token material, or invents a live FRP fleet.
 */

import {
  observedStatus,
  publicHostname,
  publicTunnelUrl,
  sanitizeProtocol,
  sanitizeTarget,
  statusLabel,
  tunnelBaseDomain,
  isUuid,
  type TunnelProtocol,
  type TunnelStatus,
} from '@/lib/tunnel/inventory';
import type { TunnelIngressProbe } from '@/lib/tunnel/probe';

export type AdminTunnel = {
  id: string;
  name: string;
  protocol: TunnelProtocol;
  subdomain: string;
  hostname: string;
  hostnameNote: string;
  target: string;
  localPort: number | null;
  remotePort: number | null;
  publicUrl: string;
  status: TunnelStatus;
  storedStatus: string;
  statusLabel: string;
  createdAt: string;
  updatedAt: string;
  connectedAt: string | null;
  userId: string;
  tenantId: string;
  ownerEmail: string;
};

type TunnelRow = {
  id?: unknown;
  user_id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  subdomain?: unknown;
  protocol?: unknown;
  local_port?: unknown;
  remote_port?: unknown;
  status?: unknown;
  public_url?: unknown;
  target?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  connected_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|frpc_config|token_hash|token_prefix/i;

/** Explicit staff columns. Token plaintext, hashes, prefixes, and frpc configs stay out. */
export const TUNNEL_STAFF_SELECT =
  'id, user_id, tenant_id, name, subdomain, protocol, local_port, remote_port, status, public_url, target, created_at, updated_at, connected_at';

export const TUNNELS_INVENTORY_LIMIT = 500;

export function stripTunnelSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown; tenant_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function storedHostnameNote(hostname: string): string {
  if (hostname) {
    return `Planned hostname ${hostname}. Connector registration is not proven from this desk unless the FRP probe reports it.`;
  }
  return 'No hostname is stored. This desk does not invent a live tunnel URL.';
}

export function staffTunnelsBackendCopy(probe: Pick<TunnelIngressProbe, 'configured' | 'reachable'>) {
  if (probe.configured && probe.reachable) {
    return {
      configured: true,
      reachable: true,
      fleet: false,
      title: 'FRP ingress answered a status probe',
      detail:
        'Staff inventory lists stored customer tunnels across accounts. Connector names come from the configured ingress probe. This is not Cloudflare Tunnel, and it is not a live global PoP fleet. Tokens and hashes are never returned.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      configured: true,
      reachable: false,
      fleet: false,
      title: 'FRP ingress is configured but not reachable',
      detail:
        'Stored tunnel rows can still be listed. Connector status stays unconfirmed until the ingress admin endpoint answers. Planned hostnames are inventory, not proof of live traffic.',
    };
  }
  return {
    configured: false,
    reachable: false,
    fleet: false,
    title: 'FRP ingress is not configured',
    detail:
      'Recorded tunnels use the private relay until FRP_SERVER_URL is set. The probe does not run until FRP_SERVER_URL is set. This desk does not invent a connector fleet, and it does not show customer tokens or hashes.',
  };
}

export function tunnelsInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No tunnels',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

function asPort(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : null;
}

export function mapAdminTunnel(row: TunnelRow, probe: TunnelIngressProbe, ownerEmail: string): AdminTunnel {
  const protocol = sanitizeProtocol(row.protocol) || 'http';
  const name = String(row.name || '');
  const subdomain = String(row.subdomain || name);
  const remotePort = asPort(row.remote_port);
  const status = observedStatus({
    stored: row.status,
    name,
    subdomain,
    ingressConfigured: probe.configured,
    ingressReachable: probe.reachable,
    onlineNames: probe.onlineNames,
  });
  const parsed = sanitizeTarget(row.target || (row.local_port ? `http://127.0.0.1:${row.local_port}` : ''));
  const hostname =
    protocol === 'tcp' || protocol === 'udp'
      ? publicTunnelUrl(protocol, subdomain, tunnelBaseDomain(), remotePort)
      : publicHostname(subdomain);
  const storedPublic = String(row.public_url || '').trim();
  return {
    id: String(row.id || ''),
    name,
    protocol,
    subdomain,
    hostname,
    hostnameNote: storedHostnameNote(hostname),
    target: parsed?.target || String(row.target || ''),
    localPort: parsed?.localPort || asPort(row.local_port),
    remotePort,
    publicUrl: storedPublic || publicTunnelUrl(protocol, subdomain, tunnelBaseDomain(), remotePort),
    status,
    storedStatus: String(row.status || ''),
    statusLabel: statusLabel(status, probe.configured, probe.reachable),
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    connectedAt: status === 'online' && row.connected_at ? String(row.connected_at) : null,
    userId: String(row.user_id || ''),
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
  };
}

export function tunnelMatchesQuery(tunnel: AdminTunnel, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    tunnel.name,
    tunnel.id,
    tunnel.tenantId,
    tunnel.userId,
    tunnel.ownerEmail,
    tunnel.subdomain,
    tunnel.hostname,
    tunnel.protocol,
    tunnel.status,
    tunnel.target,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeTunnels(tunnels: AdminTunnel[]) {
  return {
    tunnels: tunnels.length,
    online: tunnels.filter((item) => item.status === 'online').length,
    waiting: tunnels.filter((item) => item.status !== 'online' && item.status !== 'error').length,
    errorMarked: tunnels.filter((item) => item.status === 'error').length,
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function staffSafeTunnelRow(row: Record<string, unknown>): Record<string, unknown> {
  return stripTunnelSecrets(row);
}
