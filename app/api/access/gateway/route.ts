import { err, ok } from '@/lib/core/api-response';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { logEvent, sql } from '@/lib/zerotrust/db';
import { checkAccess, contextByGateway, endSession, exchangeLoginCode } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function POST(request: Request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>;
  try {
    const ctx = await contextByGateway(token);
    if (!ctx) {
      const limited = consumeRateLimit(`zt-gw-bad:${clientIpFromHeaders(request.headers)}`, { limit: 30, windowMs: 60_000 });
      return err('UNAUTHORIZED', 'Invalid gateway token.', { status: limited.ok ? 401 : 429 });
    }
    const app = ctx.app;
    const ip = str(body.ip, 64);
    switch (body.action) {
      case 'config': {
        const info = (body.info && typeof body.info === 'object' ? body.info : {}) as Record<string, unknown>;
        await sql('UPDATE public.zt_apps SET gateway_seen_at = now(), gateway_info = $2 WHERE id = $1', [
          app.id,
          JSON.stringify({
            version: str(info.version, 20),
            hostname: str(info.hostname, 80),
            platform: str(info.platform, 20),
            requests: Number(info.requests) || 0,
            blocked: Number(info.blocked) || 0,
          }),
        ]);
        const events = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
        for (const raw of events) {
          const e = (raw || {}) as Record<string, unknown>;
          await logEvent({ userId: app.userId, appId: app.id, kind: 'traffic', outcome: 'denied', actor: str(e.actor), ip: str(e.ip, 64), detail: str(e.detail) });
        }
        return ok({
          app: { id: app.id, name: app.name, publicUrl: app.publicUrl, originUrl: app.originUrl, pathPrefix: app.pathPrefix, enabled: app.enabled },
          rules: ctx.rules.map((r) => ({ name: r.name, match: r.match, action: r.action, limitPerMinute: r.limitPerMinute })),
        });
      }
      case 'check': {
        const result = await checkAccess(ctx, {
          ip,
          session: str(body.session, 80),
          clientId: str(body.clientId, 80),
          clientSecret: str(body.clientSecret, 80),
        });
        if (!result.allowed && (body.clientId || body.session)) {
          if (consumeRateLimit(`zt-deny-log:${app.id}:${ip}`, { limit: 5, windowMs: 60_000 }).ok) {
            await logEvent({ userId: app.userId, appId: app.id, kind: 'request', outcome: 'denied', actor: result.email || result.service || '', ip, detail: result.reason });
          }
        }
        return ok(result);
      }
      case 'exchange': {
        const session = await exchangeLoginCode(app, { code: str(body.code, 80), state: str(body.state, 128), ip, userAgent: str(body.userAgent) });
        if (!session) return err('UNAUTHORIZED', 'Sign-in expired. Try again.', { status: 401 });
        return ok(session);
      }
      case 'logout':
        await endSession(app, str(body.session, 80));
        return ok({ done: true });
      default:
        return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
    }
  } catch {
    return err('UNAVAILABLE', 'Access checks are unavailable right now.', { status: 503 });
  }
}
