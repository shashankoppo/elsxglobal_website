import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { identityAssertion } from '@/lib/zerotrust/assertion';
import { checkAccess, contextByGateway } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

const header = (v: string) => encodeURIComponent(v).replace(/%40/g, '@');

/**
 * Forward-auth check for reverse proxies such as nginx auth_request, Traefik, and Caddy.
 * The proxy sends the gateway token in X-VH-Gateway and the visitor's credentials in the forwarded headers.
 */
export async function GET(request: Request) {
  const h = request.headers;
  try {
    const ctx = await contextByGateway(h.get('x-vh-gateway') || '');
    if (!ctx) {
      const limited = consumeRateLimit(`zt-gw-bad:${clientIpFromHeaders(h)}`, { limit: 30, windowMs: 60_000 });
      return new Response(null, { status: limited.ok ? 401 : 429 });
    }
    const cookie = /(?:^|;\s*)vh_access=(vhs_[0-9a-f]{48})/.exec(h.get('cookie') || '')?.[1] || '';
    const ip = (h.get('x-vh-client-ip') || h.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 64);
    const result = await checkAccess(ctx, {
      ip,
      session: h.get('x-vh-session') || cookie,
      clientId: (h.get('x-vh-client-id') || '').slice(0, 80),
      clientSecret: (h.get('x-vh-client-secret') || '').slice(0, 80),
      userAgent: (h.get('user-agent') || '').slice(0, 300),
    });
    if (!result.allowed) return new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } });
    const headers = new Headers({ 'cache-control': 'no-store' });
    if (result.email) headers.set('x-vh-user-email', header(result.email));
    if (result.service) headers.set('x-vh-service', header(result.service));
    if (result.claims) headers.set('x-vh-jwt-assertion', await identityAssertion(ctx.app, result.claims));
    return new Response(null, { status: 200, headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}
