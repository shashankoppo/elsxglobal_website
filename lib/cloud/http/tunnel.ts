export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import dns from 'dns/promises';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  backendCopy,
  connectorInstallSteps,
  connectorServerHost,
  connectorServerPort,
  generateFrpcConfig,
  isUuid,
  maskedToken,
  observedStatus,
  parseProxyNames,
  publicHostname,
  publicTunnelUrl,
  sanitizeProtocol,
  sanitizeSubdomain,
  defaultConnectorOrigin,
  parseConnectorService,
  sanitizeConnectorOrigin,
  sanitizeTarget,
  sanitizeTunnelName,
  statusLabel,
  tokenPrefix,
  tunnelBaseDomain,
  type TunnelProtocol,
  type TunnelStatus,
} from '@/lib/tunnel/inventory';
import { generateTunnelToken, hashTunnelToken } from '@/lib/tunnel/tokens';
import { dropRelay, originOnline } from '@/lib/tunnel/relay';
import { relayPublicUrl } from '@/lib/tunnel/publicHttp';

function resetRelay(id: string) {
  (globalThis as unknown as { __vhTunnelCache?: Map<string, unknown> }).__vhTunnelCache?.delete(id);
  dropRelay(id);
}

export interface Tunnel {
  id: string;
  name: string;
  status: TunnelStatus;
  statusLabel: string;
  protocol: TunnelProtocol;
  subdomain: string;
  hostname: string;
  target: string;
  localPort: number | null;
  publicUrl: string;
  tokenPrefix: string | null;
  tokenMasked: string;
  tokenHashed: boolean;
  createdAt: string;
  connectedAt: string | null;
}

type TunnelRow = {
  id: string;
  user_id?: string | null;
  name: string;
  subdomain?: string | null;
  protocol?: string | null;
  local_port?: number | null;
  remote_port?: number | null;
  status?: string | null;
  public_url?: string | null;
  target?: string | null;
  token_hash?: string | null;
  token_prefix?: string | null;
  created_at?: string | null;
  connected_at?: string | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

type IngressProbe = {
  configured: boolean;
  reachable: boolean;
  onlineNames: Set<string>;
};

const TUNNEL_SELECT =
  'id, user_id, name, subdomain, protocol, local_port, remote_port, status, public_url, target, token_hash, token_prefix, created_at, connected_at';

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That tunnel name or hostname is already recorded.';
  return 'The tunnel record was not saved.';
}

async function publicDnsPublished(hostname: string): Promise<boolean> {
  if (!String(process.env.FRP_SERVER_URL || '').trim()) return false;
  try {
    await dns.lookup(hostname);
    return true;
  } catch {
    return false;
  }
}

function withDnsHonesty(
  backend: ReturnType<typeof backendCopy>,
  dnsPublished: boolean,
) {
  if (!backend.configured) {
    return {
      configured: true,
      reachable: true,
      relay: true,
      dnsPublished,
      title: 'Private tunnel relay is running',
      detail:
        'Run the connector next to your service and the client on the machine that needs access. Both connect outbound over HTTPS, so no inbound port is opened.',
    };
  }
  if (dnsPublished) return { ...backend, dnsPublished: true };
  return {
    ...backend,
    dnsPublished: false,
    detail: `${backend.detail} Public DNS for ${tunnelBaseDomain()} did not resolve from this server, so planned tunnel hostnames are not published yet.`,
  };
}

async function probeIngress(): Promise<IngressProbe> {
  const base = String(process.env.FRP_SERVER_URL || '').trim();
  if (!base) return { configured: false, reachable: false, onlineNames: new Set() };

  const token = String(process.env.FRP_SERVER_TOKEN || '').trim();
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

function mapTunnel(row: TunnelRow, probe: IngressProbe): Tunnel {
  const protocol = sanitizeProtocol(row.protocol) || 'http';
  const subdomain = String(row.subdomain || row.name);
  const publicName = String(row.name || subdomain);
  const relayed = originOnline(row.id);
  const status: TunnelStatus = relayed
    ? 'online'
    : probe.configured
      ? observedStatus({
          stored: row.status,
          name: row.name,
          subdomain,
          ingressConfigured: probe.configured,
          ingressReachable: probe.reachable,
          onlineNames: probe.onlineNames,
        })
      : row.connected_at
        ? 'offline'
        : 'provisioning';
  const parsed = sanitizeTarget(row.target || (row.local_port ? `http://127.0.0.1:${row.local_port}` : ''));
  return {
    id: row.id,
    name: row.name,
    status,
    statusLabel: relayed
      ? 'Healthy'
      : probe.configured
        ? statusLabel(status, probe.configured, probe.reachable)
        : status === 'offline'
          ? 'Down'
          : 'Inactive',
    protocol,
    subdomain,
    hostname:
      !probe.configured && protocol !== 'tcp' && protocol !== 'udp'
        ? relayPublicUrl(publicName).replace(/^https?:\/\//, '').replace(/\/$/, '')
        : protocol === 'tcp' || protocol === 'udp'
          ? publicTunnelUrl(protocol, subdomain, tunnelBaseDomain(), row.remote_port)
          : publicHostname(subdomain),
    target: parsed?.target || row.target || '',
    localPort: parsed?.localPort || row.local_port || null,
    publicUrl:
      !probe.configured && protocol !== 'tcp' && protocol !== 'udp'
        ? relayPublicUrl(publicName)
        : publicTunnelUrl(protocol, subdomain, tunnelBaseDomain(), row.remote_port),
    tokenPrefix: row.token_prefix || null,
    tokenMasked: maskedToken(row.token_prefix),
    tokenHashed: Boolean(row.token_hash),
    createdAt: row.created_at || '',
    connectedAt: status === 'online' ? row.connected_at || null : null,
  };
}

async function ownedTunnel(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase.from('cloud_tunnels').select(TUNNEL_SELECT).in('user_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data: (data as TunnelRow | null) || null, error };
}

async function persistObservedStatus(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  rows: TunnelRow[],
  probe: IngressProbe,
) {
  if (!probe.reachable) return;
  for (const row of rows) {
    const next = observedStatus({
      stored: row.status,
      name: row.name,
      subdomain: row.subdomain,
      ingressConfigured: probe.configured,
      ingressReachable: probe.reachable,
      onlineNames: probe.onlineNames,
    });
    if (next === row.status || originOnline(row.id)) continue;
    const patch: Record<string, string | null> = { status: next };
    if (next === 'online') patch.connected_at = new Date().toISOString();
    await supabase.from('cloud_tunnels').update(patch).eq('id', row.id).eq('user_id', String(row.user_id || userId));
    row.status = next;
    if (next === 'online') row.connected_at = String(patch.connected_at);
  }
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
    targetService: 'network',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function connectorPayload(probe: IngressProbe) {
  return {
    host: connectorServerHost(),
    port: connectorServerPort(),
    baseDomain: tunnelBaseDomain(),
    steps: connectorInstallSteps({ configured: probe.configured, reachable: probe.reachable }),
  };
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to view tunnels.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'tunnel');
    if (unpaid) return unpaid;

    const { searchParams } = new URL(req.url);
    const tunnelKey = searchParams.get('id') || searchParams.get('tunnel') || searchParams.get('name');
    const probe = await probeIngress();
    const backend = withDnsHonesty(backendCopy(probe.configured, probe.reachable), await publicDnsPublished(tunnelBaseDomain()));
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    if (tunnelKey) {
      const { data, error } = await ownedTunnel(supabase, ownerIds, tunnelKey);
      if (error) return err('PERSIST_FAILED', 'The tunnel could not be read.', { status: 503 });
      if (!data) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
      if (await callerMayOperateCloudOwner(supabase, user.id, String(data.user_id || user.id))) {
        await persistObservedStatus(supabase, String(data.user_id || user.id), [data], probe);
      }
      const tunnel = mapTunnel(data, probe);
      const parsed = sanitizeTarget(tunnel.target || (tunnel.localPort ? `http://127.0.0.1:${tunnel.localPort}` : ''));
      return ok({
        tunnel: {
          ...tunnel,
          canOperate: await callerMayOperateCloudOwner(supabase, user.id, String(data.user_id || user.id)),
        },
        frpcConfig: generateFrpcConfig({
          name: tunnel.name,
          protocol: tunnel.protocol,
          subdomain: tunnel.subdomain,
          localIp: parsed?.localIp || '127.0.0.1',
          localPort: parsed?.localPort || tunnel.localPort || 80,
        }),
        backend,
        connector: connectorPayload(probe),
      });
    }

    const { data, error } = await supabase
      .from('cloud_tunnels')
      .select(TUNNEL_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Tunnels could not be loaded.', { status: 503 });

    const rows = ((data || []) as TunnelRow[]).slice();
    const writable = [];
    for (const row of rows) {
      if (await callerMayOperateCloudOwner(supabase, user.id, String(row.user_id || user.id))) writable.push(row);
    }
    if (writable.length) await persistObservedStatus(supabase, user.id, writable, probe);
    const tunnels = [];
    for (const row of rows) {
      tunnels.push({
        ...mapTunnel(row, probe),
        canOperate: await callerMayOperateCloudOwner(supabase, user.id, String(row.user_id || user.id)),
      });
    }
    const canCreate = await callerMayOperateCloudOwner(supabase, user.id, user.id);
    return ok({
      tunnels,
      canCreate,
      stats: {
        total: tunnels.length,
        online: tunnels.filter((t) => t.status === 'online').length,
        waiting: tunnels.filter((t) => t.status !== 'online').length,
      },
      backend,
      connector: connectorPayload(probe),
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'Tunnels could not be loaded.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await req.json().catch(() => null);
    if (!parsedBody || typeof parsedBody !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsedBody as Record<string, unknown>;
    const action = String(body.action || 'create_tunnel');
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage tunnels.', { status: 401 });

    if (body.intent) {
      return err(
        'BAD_REQUEST',
        'Submit tunnel actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 },
      );
    }

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, action, { category: 'tunnels' });
    if (blocked) {
      const { zeroTrustEntitled } = await import('@/lib/zerotrust/entitlement');
      const owners = await listCloudDeskOwnerIds(supabase, user.id).catch(() => [user.id]);
      let bundled = false;
      for (const owner of owners) {
        if (await zeroTrustEntitled(user, owner).catch(() => false)) {
          bundled = true;
          break;
        }
      }
      if (!bundled) return blocked;
    }

    const options = (body.options || {}) as GatewayOptions;
    const probe = await probeIngress();
    const backend = withDnsHonesty(backendCopy(probe.configured, probe.reachable), await publicDnsPublished(tunnelBaseDomain()));

    if (action === 'create_tunnel' || action === 'create') {
      const name = sanitizeTunnelName(String(body.name || body.tunnelName || ''));
      if (!name) {
        return err('BAD_REQUEST', 'Tunnel name must be 2–63 characters of letters, numbers, or hyphen.', { status: 400 });
      }
      const protocol = sanitizeProtocol(body.protocol ?? 'http');
      if (!protocol) return err('BAD_REQUEST', 'Protocol must be http, https, tcp, or udp.', { status: 400 });
      let subdomain = sanitizeSubdomain(body.subdomain, name);
      if (!subdomain) {
        return err('BAD_REQUEST', 'Subdomain must be 2–63 characters of letters, numbers, or hyphen.', { status: 400 });
      }
      const requestedOrigin = body.target ?? body.localPort ?? body.service;
      const target = requestedOrigin == null || String(requestedOrigin).trim() === ''
        ? defaultConnectorOrigin()
        : sanitizeConnectorOrigin(requestedOrigin) || parseConnectorService(requestedOrigin);
      if (!target) {
        return err('BAD_REQUEST', 'The local service must be on the connector machine, such as http://localhost:8080.', {
          status: 400,
        });
      }

      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;
      const { count } = await supabase
        .from('cloud_tunnels')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', ownerId);
      if ((count || 0) >= 25) return err('CONFLICT', 'This account has reached the limit of 25 tunnels.', { status: 409 });

      const { data: existingName } = await supabase
        .from('cloud_tunnels')
        .select('id')
        .eq('user_id', ownerId)
        .eq('name', name)
        .maybeSingle();
      if (existingName) return err('CONFLICT', 'That tunnel name is already on this account.', { status: 409 });

      const { data: existingHost } = await supabase
        .from('cloud_tunnels')
        .select('id')
        .eq('subdomain', subdomain)
        .maybeSingle();
      if (existingHost && body.subdomain) {
        return err('CONFLICT', 'That tunnel hostname is already recorded.', { status: 409 });
      }
      if (existingHost) {
        subdomain = `${name.slice(0, 50).replace(/-+$/, '')}-${generateTunnelToken().slice(0, 8)}`;
      }

      const gate = await gatewayOrContinue(user.id, 'create_tunnel', `network://tunnels/${name}`, {
        name,
        protocol,
        subdomain,
        target: target.target,
      }, options);
      if (gate.pending) return gate.pending;

      const token = generateTunnelToken();
      const publicUrl =
        !probe.configured && protocol !== 'tcp' && protocol !== 'udp'
          ? relayPublicUrl(name)
          : publicTunnelUrl(protocol, subdomain);
      const { data: inserted, error: insertError } = await supabase
        .from('cloud_tunnels')
        .insert({
          user_id: ownerId,
          tenant_id: ownerId,
          name,
          protocol,
          subdomain,
          target: target.target,
          local_port: target.localPort,
          public_url: publicUrl,
          token: '',
          token_hash: hashTunnelToken(token),
          token_prefix: tokenPrefix(token),
          status: 'provisioning',
          frpc_config: generateFrpcConfig({
            name,
            protocol,
            subdomain,
            localIp: target.localIp,
            localPort: target.localPort,
          }),
        })
        .select(TUNNEL_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      const tunnel = mapTunnel(inserted as TunnelRow, probe);
      return ok({
        status: 'executed',
        tunnel,
        token,
        tokenShownOnce: true,
        frpcConfig: generateFrpcConfig({
          name,
          protocol,
          subdomain,
          localIp: target.localIp,
          localPort: target.localPort,
          token,
        }),
        backend,
        connector: connectorPayload(probe),
        gateway: gate.result,
      });
    }

    if (action === 'rotate_token') {
      const tunnelKey = String(body.id || body.tunnelId || body.name || '');
      if (!tunnelKey) return err('BAD_REQUEST', 'Tunnel ID is required.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: owned, error } = await ownedTunnel(supabase, ownerIds, tunnelKey);
      if (error) return err('PERSIST_FAILED', 'The tunnel could not be read.', { status: 503 });
      if (!owned) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const tunnelOwnerId = String(owned.user_id || user.id);

      const gate = await gatewayOrContinue(user.id, 'rotate_token', `network://tunnels/${owned.id}`, { tunnelId: owned.id }, options);
      if (gate.pending) return gate.pending;

      const token = generateTunnelToken();
      const { data: updated, error: updateError } = await supabase
        .from('cloud_tunnels')
        .update({
          token: '',
          token_hash: hashTunnelToken(token),
          token_prefix: tokenPrefix(token),
          status: 'provisioning',
          connected_at: null,
        })
        .eq('id', owned.id)
        .eq('user_id', tunnelOwnerId)
        .select(TUNNEL_SELECT)
        .single();
      if (updateError || !updated) return err('PERSIST_FAILED', 'The tunnel token was not rotated.', { status: 503 });
      resetRelay(owned.id);

      const tunnel = mapTunnel(updated as TunnelRow, probe);
      const parsed = sanitizeTarget(tunnel.target || (tunnel.localPort ? `http://127.0.0.1:${tunnel.localPort}` : ''));
      return ok({
        status: 'executed',
        tunnel,
        token,
        tokenShownOnce: true,
        frpcConfig: generateFrpcConfig({
          name: tunnel.name,
          protocol: tunnel.protocol,
          subdomain: tunnel.subdomain,
          localIp: parsed?.localIp || '127.0.0.1',
          localPort: parsed?.localPort || tunnel.localPort || 80,
          token,
        }),
        backend,
        connector: connectorPayload(probe),
        gateway: gate.result,
      });
    }

    if (action === 'delete_tunnel' || action === 'delete' || action === 'revoke') {
      const tunnelKey = String(body.id || body.tunnelId || body.name || '');
      if (!tunnelKey) return err('BAD_REQUEST', 'Tunnel ID is required.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      return revokeTunnel(supabase, user.id, ownerIds, tunnelKey, options, probe);
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The tunnel change was not saved.', { status: 500 });
  }
}

async function revokeTunnel(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  ownerIds: string[],
  tunnelKey: string,
  options: GatewayOptions,
  probe: IngressProbe,
) {
  const { data: owned, error } = await ownedTunnel(supabase, ownerIds, tunnelKey);
  if (error) return err('PERSIST_FAILED', 'The tunnel could not be read.', { status: 503 });
  if (!owned) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
  const blockedOp = await refuseUnlessCloudOperator(supabase, userId, String(owned.user_id || userId));
  if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
  const tunnelOwnerId = String(owned.user_id || userId);

  const gate = await gatewayOrContinue(userId, 'delete_tunnel', `network://tunnels/${owned.id}`, { tunnelId: owned.id }, options);
  if (gate.pending) return gate.pending;

  if (probe.configured && probe.reachable) {
    const base = String(process.env.FRP_SERVER_URL || '').trim().replace(/\/+$/, '');
    const token = String(process.env.FRP_SERVER_TOKEN || '').trim();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      const credentials = token.includes(':') ? token : `admin:${token}`;
      headers.Authorization = `Basic ${Buffer.from(credentials).toString('base64')}`;
      headers['X-FRP-Token'] = token;
    }
    try {
      await fetch(`${base}/api/proxy/${encodeURIComponent(owned.name)}`, { method: 'DELETE', headers });
    } catch {
      /* inventory revoke still proceeds */
    }
  }

  const { error: deleteError } = await supabase.from('cloud_tunnels').delete().eq('id', owned.id).eq('user_id', tunnelOwnerId);
  if (deleteError) return err('PERSIST_FAILED', 'The tunnel was not revoked.', { status: 503 });
  resetRelay(owned.id);
  return ok({ status: 'executed', message: 'Tunnel revoked.', gateway: gate.result });
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const tunnelKey = String(
      searchParams.get('id') || searchParams.get('name') || body.id || body.tunnelId || body.name || '',
    );
    if (!tunnelKey) return err('BAD_REQUEST', 'Tunnel ID is required.', { status: 400 });

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to revoke tunnels.', { status: 401 });
    const probe = await probeIngress();
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    return revokeTunnel(supabase, user.id, ownerIds, tunnelKey, (body.options || {}) as GatewayOptions, probe);
  } catch {
    return err('INTERNAL_ERROR', 'The tunnel was not revoked.', { status: 500 });
  }
}
