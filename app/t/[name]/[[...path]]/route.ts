import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizeSubdomain } from '@/lib/tunnel/inventory';
import { proxyPublicTunnel, tunnelStatusResponse, type PublicTunnelRow } from '@/lib/tunnel/publicHttp';
import { one, sql } from '@/lib/zerotrust/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SELECT = `id, name, subdomain, protocol, target, local_port, paused, access_app_id, routes`;

async function findPublicTunnel(key: string): Promise<PublicTunnelRow | null> {
  const bySubdomain = await one<PublicTunnelRow>(
    `SELECT ${SELECT} FROM public.cloud_tunnels WHERE subdomain = $1`,
    [key],
  );
  if (bySubdomain) return bySubdomain;
  const named = await sql<PublicTunnelRow>(
    `SELECT ${SELECT} FROM public.cloud_tunnels WHERE name = $1 LIMIT 2`,
    [key],
  );
  return named.length === 1 ? named[0] : null;
}

async function handle(request: Request, name: string) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`tunnel-http:${ip}`, { limit: 240, windowMs: 60_000 });
  if (!limited.ok) {
    return tunnelStatusResponse(request, 429, 'Too many requests', 'Retry shortly.');
  }
  const key = sanitizeSubdomain(name, name);
  if (!key) {
    return tunnelStatusResponse(request, 404, 'Tunnel not found', 'That public tunnel URL is not registered.');
  }
  try {
    const row = await findPublicTunnel(key);
    if (!row) return tunnelStatusResponse(request, 404, 'Tunnel not found', 'That public tunnel URL is not registered.');
    return proxyPublicTunnel(row, request, key);
  } catch {
    return tunnelStatusResponse(request, 503, 'Tunnel unavailable', 'The tunnel could not be reached.');
  }
}

export async function GET(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function POST(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function PUT(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function PATCH(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function DELETE(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function HEAD(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { Allow: 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS' } });
}
