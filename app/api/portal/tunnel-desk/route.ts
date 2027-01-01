import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { callerMayOperateCloudOwner, listCloudDeskOwnerIds } from '@/lib/portal/cloudDeskAccess';
import { isUuid, parseConnectorService, sanitizeConnectorOrigin, sanitizeProtocol } from '@/lib/tunnel/inventory';
import { dropClients, dropRelay, listOrigins, relayStats } from '@/lib/tunnel/relay';
import { relayPublicUrl } from '@/lib/tunnel/publicHttp';
import { hostnameClaimedByOtherTunnel } from '@/lib/tunnel/hostnames';
import { MAX_TUNNEL_ROUTES, isPublicRoute, parseRoute, readRoutes, routeMatchKey } from '@/lib/tunnel/routes';
import { hashSecret, iso, logEvent, newSecret, one, sql } from '@/lib/zerotrust/db';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;

const SELECT = `id, user_id, name, subdomain, protocol, target, description, routes, paused, access_app_id, client_prefix, last_seen_at,
  connector_info, bytes_in, bytes_out, connections`;

function view(r: Row) {
  const live = relayStats(String(r.id));
  const publicName = String(r.name || r.subdomain || '');
  return {
    id: String(r.id),
    name: String(r.name || ''),
    protocol: String(r.protocol || ''),
    target: String(r.target || ''),
    description: String(r.description || ''),
    routes: readRoutes(r.routes),
    paused: r.paused === true,
    accessAppId: r.access_app_id ? String(r.access_app_id) : null,
    clientPrefix: r.client_prefix ? String(r.client_prefix) : null,
    lastSeenAt: iso(r.last_seen_at),
    connector: (r.connector_info as Record<string, unknown>) || {},
    bytesIn: Number(r.bytes_in) || 0,
    bytesOut: Number(r.bytes_out) || 0,
    connections: Number(r.connections) || 0,
    publicUrl: publicName ? relayPublicUrl(publicName) : '',
    live,
    replicas: listOrigins(String(r.id)),
    health: r.paused === true ? 'Paused' : live.online ? 'Healthy' : r.last_seen_at ? 'Down' : 'Inactive',
  };
}

async function detail(row: Row) {
  const [events, apps] = await Promise.all([
    sql('SELECT id, outcome, actor, ip, detail, created_at FROM public.zt_events WHERE tunnel_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 50', [row.id, row.user_id]),
    sql('SELECT id, name, kind FROM public.zt_apps WHERE user_id = $1 ORDER BY name', [row.user_id]),
  ]);
  return {
    tunnel: view(row),
    events: events.map((e) => ({ id: String(e.id), outcome: String(e.outcome), actor: String(e.actor || ''), ip: String(e.ip || ''), detail: String(e.detail || ''), createdAt: iso(e.created_at) })),
    apps: apps.map((a) => ({ id: String(a.id), name: String(a.name), kind: String(a.kind) })),
  };
}

async function deskGet(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const id = new URL(request.url).searchParams.get('id') || '';
  try {
    const owners = await listCloudDeskOwnerIds(auth.supabase, auth.userId);
    if (!id) {
      const rows = await sql(`SELECT ${SELECT} FROM public.cloud_tunnels WHERE user_id = ANY($1::uuid[])`, [owners]);
      const tunnels = [];
      for (const row of rows) {
        tunnels.push({ ...view(row), canOperate: await callerMayOperateCloudOwner(auth.supabase, auth.userId, String(row.user_id)) });
      }
      return ok({ tunnels });
    }
    if (!isUuid(id)) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
    const row = await one(`SELECT ${SELECT} FROM public.cloud_tunnels WHERE id = $1 AND user_id = ANY($2::uuid[])`, [id, owners]);
    if (!row) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
    const canOperate = await callerMayOperateCloudOwner(auth.supabase, auth.userId, String(row.user_id));
    return ok({ ...(await detail(row)), canOperate });
  } catch {
    return err('UNAVAILABLE', 'Tunnel details could not be loaded.', { status: 503 });
  }
}

async function deskPost(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>;
  const id = String(body.id || '');
  if (!isUuid(id)) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
  try {
    const owners = await listCloudDeskOwnerIds(auth.supabase, auth.userId);
    const row = await one(`SELECT ${SELECT} FROM public.cloud_tunnels WHERE id = $1 AND user_id = ANY($2::uuid[])`, [id, owners]);
    if (!row) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
    const owner = String(row.user_id);
    if (!(await callerMayOperateCloudOwner(auth.supabase, auth.userId, owner))) {
      return err('FORBIDDEN', 'An operator seat is required to change this tunnel.', { status: 403 });
    }
    const update = (set: string, params: unknown[]) =>
      one(`UPDATE public.cloud_tunnels SET ${set} WHERE id = $1 AND user_id = $2 RETURNING ${SELECT}`, [id, owner, ...params]);
    let next: Row | null = null;
    let note = '';
    let clientKey: string | undefined;

    switch (body.action) {
      case 'update': {
        const target = parseConnectorService(body.service ?? body.target ?? body.localPort) || sanitizeConnectorOrigin(body.target ?? body.localPort);
        const protocol = sanitizeProtocol(body.protocol);
        if (!target || !protocol) {
          return err('BAD_REQUEST', 'Enter a valid protocol and a local service such as http://localhost:8080.', { status: 400 });
        }
        next = await update('description = $3, target = $4, local_port = $5, protocol = $6', [
          String(body.description || '').trim().slice(0, 200), target.target, target.localPort, protocol,
        ]);
        note = 'Updated tunnel settings';
        break;
      }
      case 'routes': {
        const input = Array.isArray(body.routes) ? body.routes : [];
        if (input.length > MAX_TUNNEL_ROUTES) return err('BAD_REQUEST', `A tunnel can have up to ${MAX_TUNNEL_ROUTES} extra routes.`, { status: 400 });
        if (input.some((r) => !parseRoute(r))) {
          return err('BAD_REQUEST', 'Each route needs a lowercase name, a local service such as http://localhost:8080, and an optional hostname or path.', { status: 400 });
        }
        const routes = readRoutes(input);
        if (routes.length !== input.length) return err('BAD_REQUEST', 'Route names and hostname-path pairs must be unique.', { status: 400 });
        const publicKeys = new Set<string>();
        for (const route of routes) {
          if (!isPublicRoute(route)) continue;
          const key = routeMatchKey(route);
          if (publicKeys.has(key)) return err('BAD_REQUEST', 'Each public hostname and path pair must be unique.', { status: 400 });
          publicKeys.add(key);
        }
        const claimed = await hostnameClaimedByOtherTunnel(id, routes.map((route) => route.hostname || '').filter(Boolean));
        if (claimed) return err('CONFLICT', `Hostname ${claimed} is already mapped to another tunnel.`, { status: 409 });
        next = await update('routes = $3::jsonb', [JSON.stringify(routes)]);
        note = `Saved ${routes.length} routes`;
        break;
      }
      case 'pause': {
        const paused = body.paused === true;
        next = await update(`paused = $3, status = CASE WHEN $3 THEN 'offline' ELSE status END`, [paused]);
        if (paused) dropRelay(id);
        note = paused ? 'Paused tunnel' : 'Resumed tunnel';
        break;
      }
      case 'access': {
        const appId = body.appId ? String(body.appId) : null;
        if (appId) {
          if (!isUuid(appId) || !(await one('SELECT id FROM public.zt_apps WHERE id = $1 AND user_id = $2', [appId, owner]))) {
            return err('NOT_FOUND', 'Application not found.', { status: 404 });
          }
        }
        next = await update('access_app_id = $3', [appId]);
        dropClients(id);
        note = appId ? 'Attached a Zero Trust application' : 'Switched to client key access';
        break;
      }
      case 'client_key': {
        clientKey = newSecret('vhk');
        next = await update('client_hash = $3, client_prefix = $4', [hashSecret(clientKey), clientKey.slice(0, 10)]);
        dropClients(id);
        note = 'Issued a new client key';
        break;
      }
      case 'disconnect_clients':
        dropClients(id);
        next = row;
        note = 'Disconnected all clients';
        break;
      default:
        return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
    }
    (globalThis as unknown as { __vhTunnelCache?: Map<string, unknown> }).__vhTunnelCache?.delete(id);
    await logEvent({ userId: owner, tunnelId: id, kind: 'tunnel', outcome: 'info', actor: auth.user.email || auth.userId, detail: note });
    return ok({ ...(await detail(next!)), canOperate: true, clientKey });
  } catch {
    return err('UNAVAILABLE', 'The tunnel change was not saved.', { status: 503 });
  }
}

const handlers = withDeskEvents('desk.connectors', withDeskEvents('desk.tunnels', { GET: deskGet, POST: deskPost }));
export const GET = handlers.GET;
export const POST = handlers.POST;
