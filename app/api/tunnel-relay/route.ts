import { err, ok } from '@/lib/core/api-response';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { sanitizeTarget } from '@/lib/tunnel/inventory';
import { attachClient, attachOrigin, fromClient, isOrigin, fromOrigin, originOnline, parseFrames, receive, takeCounters, MAX_ORIGIN_REPLICAS, originCount, noteOrigin } from '@/lib/tunnel/relay';
import { readRoutes } from '@/lib/tunnel/routes';
import { hashSecret, logEvent, one, sameSecret, sql } from '@/lib/zerotrust/db';
import { checkAccess, contextById } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

type TunnelRow = {
  id: string;
  user_id: string;
  name: string;
  protocol: string;
  target: string | null;
  local_port: number | null;
  token_hash: string | null;
  client_hash: string | null;
  routes: unknown;
  paused: boolean;
  access_app_id: string | null;
};

const g = globalThis as unknown as { __vhTunnelCache?: Map<string, { at: number; row: TunnelRow | null }>; __vhTunnelFlush?: Map<string, number> };
const cache = (g.__vhTunnelCache ||= new Map());
const flushed = (g.__vhTunnelFlush ||= new Map());

const TUNNEL_RELAY_SELECT =
  'id, user_id, name, protocol, target, local_port, token_hash, client_hash, routes, paused, access_app_id';

function rememberTunnel(id: string, row: TunnelRow | null) {
  if (cache.size > 2000) cache.clear();
  cache.set(id, { at: Date.now(), row });
}

async function loadTunnel(id: string): Promise<TunnelRow | null> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < 5_000) return hit.row;
  const row = await one<TunnelRow>(
    `SELECT ${TUNNEL_RELAY_SELECT} FROM public.cloud_tunnels WHERE id = $1`,
    [id],
  );
  rememberTunnel(id, row);
  return row;
}

async function loadTunnelByTokenHash(tokenHash: string): Promise<TunnelRow | null> {
  const row = await one<TunnelRow>(
    `SELECT ${TUNNEL_RELAY_SELECT} FROM public.cloud_tunnels WHERE token_hash = $1`,
    [tokenHash],
  );
  if (row) rememberTunnel(row.id, row);
  return row;
}

function routeProtocol(protocol: string): 'tcp' | 'udp' {
  return protocol === 'udp' ? 'udp' : 'tcp';
}

function routesFor(t: TunnelRow) {
  const main = sanitizeTarget(t.target || (t.local_port ? `127.0.0.1:${t.local_port}` : ''));
  const protocol = routeProtocol(t.protocol);
  return [
    ...(main ? [{ name: 'default', host: main.localIp, port: main.localPort, protocol }] : []),
    ...readRoutes(t.routes).map((route) => ({ ...route, protocol })),
  ];
}

async function heartbeat(t: TunnelRow, info: Record<string, unknown> | null) {
  const last = flushed.get(t.id) || 0;
  if (!info && Date.now() - last < 15_000) return;
  flushed.set(t.id, Date.now());
  const c = takeCounters(t.id);
  await sql(
    `UPDATE public.cloud_tunnels SET last_seen_at = now(), status = 'online',
       connected_at = CASE WHEN $5::boolean THEN now() ELSE coalesce(connected_at, now()) END,
       connector_info = coalesce($6::jsonb, connector_info),
       bytes_in = bytes_in + $2, bytes_out = bytes_out + $3, connections = connections + $4
     WHERE id = $1`,
    [t.id, c.bytesIn, c.bytesOut, c.connections, Boolean(info), info ? JSON.stringify(info) : null],
  );
}

const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  const tunnelId = request.headers.get('x-vh-tunnel') || '';
  const peer = request.headers.get('x-vh-peer') || '';
  const side = request.headers.get('x-vh-side');
  const originTokenOnly = side === 'origin' && !tunnelId;
  if ((!originTokenOnly && !/^[0-9a-f-]{36}$/i.test(tunnelId)) || !/^[A-Za-z0-9_-]{16,64}$/.test(peer) || (side !== 'origin' && side !== 'client')) {
    return err('BAD_REQUEST', 'Invalid connector request.', { status: 400 });
  }
  if (Number(request.headers.get('content-length') || 0) > 2_000_000) return err('TOO_LARGE', 'Connector batch is too large.', { status: 413 });
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>;
  const op = String(body.op || '');

  try {
    const deny = () => {
      const limited = consumeRateLimit(`relay-bad:${ip}`, { limit: 30, windowMs: 60_000 });
      return err('UNAUTHORIZED', 'This connector is not authorized.', { status: limited.ok ? 401 : 429 });
    };
    let t = tunnelId ? await loadTunnel(tunnelId) : null;
    if (side === 'origin') {
      const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      if (!t && originTokenOnly && token) t = await loadTunnelByTokenHash(hashSecret(token));
      if (!t) return deny();
      if (!token || !t.token_hash || !sameSecret(hashSecret(token), t.token_hash)) return deny();
      const info = (body.info || {}) as Record<string, unknown>;
      const originInfo = { version: str(info.version, 20), hostname: str(info.hostname), platform: str(info.platform, 20), ip };
      if (op === 'probe') {
        return ok({
          id: t.id,
          name: t.name,
          routes: routesFor(t),
          online: originOnline(t.id),
          replicas: originCount(t.id),
          paused: Boolean(t.paused),
        });
      }
      if (t.paused) return err('PAUSED', 'This tunnel is paused.', { status: 423 });
      if (!isOrigin(t.id, peer) && originCount(t.id) >= MAX_ORIGIN_REPLICAS) {
        return err('BUSY', 'This tunnel already has the maximum number of connector replicas.', { status: 429 });
      }
      const fresh = attachOrigin(t.id, peer);
      if (!isOrigin(t.id, peer)) {
        return err('BUSY', 'This tunnel already has the maximum number of connector replicas.', { status: 429 });
      }
      noteOrigin(t.id, peer, originInfo);
      if (fresh) {
        await heartbeat(t, originInfo);
        await logEvent({ userId: t.user_id, tunnelId: t.id, kind: 'tunnel', outcome: 'info', actor: str(info.hostname), ip, detail: 'Connector came online' });
      } else {
        await heartbeat(t, null);
      }
      if (op === 'send') {
        fromOrigin(t.id, peer, parseFrames(body.frames));
        return ok({});
      }
      const routes = routesFor(t);
      if (op === 'hello') return ok({ id: t.id, name: t.name, protocol: t.protocol, routes });
      const frames = await receive(t.id, 'origin', peer);
      if (!frames) return err('RESET', 'Reconnect this connector replica.', { status: 409 });
      return ok({ frames, routes });
    }

    if (!t) return deny();

    let actor = 'client key';
    if (t.access_app_id) {
      const ctx = await contextById(t.access_app_id);
      if (!ctx || ctx.app.userId !== t.user_id) return deny();
      const access = await checkAccess(ctx, {
        ip,
        session: request.headers.get('x-vh-session') || '',
        clientId: request.headers.get('x-vh-client-id') || '',
        clientSecret: request.headers.get('x-vh-client-secret') || '',
      });
      if (!access.allowed) {
        if (op === 'hello') await logEvent({ userId: t.user_id, appId: ctx.app.id, tunnelId: t.id, kind: 'tunnel', outcome: 'denied', actor: access.email || access.service || '', ip, detail: access.reason });
        return err('FORBIDDEN', access.reason, { status: 403 });
      }
      actor = access.email || access.service || 'bypass';
    } else {
      const key = request.headers.get('x-vh-client-key') || '';
      if (!key || !t.client_hash || !sameSecret(hashSecret(key), t.client_hash)) return deny();
    }
    if (t.paused) return err('PAUSED', 'This tunnel is paused.', { status: 423 });
    if (!attachClient(t.id, peer)) return err('BUSY', 'Too many clients are connected to this tunnel.', { status: 429 });
    const routes = routesFor(t);
    if (op === 'hello') {
      await logEvent({ userId: t.user_id, appId: t.access_app_id, tunnelId: t.id, kind: 'tunnel', outcome: 'allowed', actor, ip, detail: 'Client connected' });
      return ok({ name: t.name, protocol: t.protocol, routes: routes.map((r) => ({ name: r.name, port: r.port, protocol: r.protocol })), online: originOnline(t.id) });
    }
    if (op === 'send') {
      fromClient(t.id, peer, parseFrames(body.frames), new Set(routes.map((r) => r.name)));
      return ok({});
    }
    const frames = await receive(t.id, 'client', peer);
    if (!frames) return err('RESET', 'Reconnect to this tunnel.', { status: 409 });
    return ok({ frames, online: originOnline(t.id) });
  } catch {
    return err('UNAVAILABLE', 'The tunnel relay is unavailable right now.', { status: 503 });
  }
}
