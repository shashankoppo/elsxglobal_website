import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { findTunnelByPublicHostname } from '@/lib/tunnel/hostnames';
import { proxyPublicTunnel, requestPublicHostname, tunnelStatusResponse } from '@/lib/tunnel/publicHttp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`tunnel-host:${ip}`, { limit: 240, windowMs: 60_000 });
  if (!limited.ok) {
    return tunnelStatusResponse(request, 429, 'Too many requests', 'Retry shortly.');
  }
  const host = requestPublicHostname(request);
  try {
    const row = await findTunnelByPublicHostname(host);
    if (!row) {
      return tunnelStatusResponse(request, 404, 'Hostname not found', 'That hostname is not mapped to a tunnel on this deployment.');
    }
    return proxyPublicTunnel(row, request, row.name, { hostIngress: true });
  } catch {
    return tunnelStatusResponse(request, 503, 'Tunnel unavailable', 'The tunnel could not be reached.');
  }
}

export async function GET(request: Request) {
  return handle(request);
}
export async function POST(request: Request) {
  return handle(request);
}
export async function PUT(request: Request) {
  return handle(request);
}
export async function PATCH(request: Request) {
  return handle(request);
}
export async function DELETE(request: Request) {
  return handle(request);
}
export async function HEAD(request: Request) {
  return handle(request);
}
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { Allow: 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS' } });
}
