import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizeSubdomain } from '@/lib/tunnel/inventory';
import { proxyPublicTunnel, type PublicTunnelRow } from '@/lib/tunnel/publicHttp';
import { one } from '@/lib/zerotrust/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request, name: string) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`tunnel-http:${ip}`, { limit: 120, windowMs: 60_000 });
  if (!limited.ok) {
    return Response.json({ error: 'Too many requests. Retry shortly.' }, { status: 429 });
  }
  const subdomain = sanitizeSubdomain(name, name);
  if (!subdomain) {
    return Response.json({ error: 'Tunnel not found.' }, { status: 404 });
  }
  try {
    const row = await one<PublicTunnelRow>(
      `SELECT id, name, subdomain, protocol, target, local_port, paused, access_app_id, routes
       FROM public.cloud_tunnels WHERE subdomain = $1 OR name = $1`,
      [subdomain],
    );
    if (!row) return Response.json({ error: 'Tunnel not found.' }, { status: 404 });
    return proxyPublicTunnel(row, request, String(row.subdomain || row.name));
  } catch {
    return Response.json({ error: 'The tunnel could not be reached.' }, { status: 503 });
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
