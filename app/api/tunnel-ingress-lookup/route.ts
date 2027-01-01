import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { findTunnelByPublicHostname } from '@/lib/tunnel/hostnames';
import { parsePublicHostname } from '@/lib/tunnel/routes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`tunnel-lookup:${ip}`, { limit: 120, windowMs: 60_000 });
  if (!limited.ok) {
    return Response.json({ name: null }, { status: 429, headers: { 'cache-control': 'no-store' } });
  }
  const host = parsePublicHostname(new URL(request.url).searchParams.get('host') || '');
  if (!host) return Response.json({ name: null }, { headers: { 'cache-control': 'no-store' } });
  try {
    const row = await findTunnelByPublicHostname(host);
    return Response.json({ name: row?.name || null }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return Response.json({ name: null }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
