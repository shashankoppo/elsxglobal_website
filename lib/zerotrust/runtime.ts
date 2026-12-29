import crypto from 'crypto';
import { hashSecret, logEvent, newSecret, one, sameSecret, sql } from '@/lib/zerotrust/db';
import { evaluateAccess, type GatewayRule, type Group, type Policy, type Verdict } from '@/lib/zerotrust/policy';
import { appContext, loadApp, mapApp, mapRule, type ZtApp, type ZtSettings } from '@/lib/zerotrust/store';

type Ctx = { app: ZtApp; policies: Policy[]; groups: Group[]; settings: ZtSettings; rules: GatewayRule[] };

const TTL = 10_000;
const g = globalThis as unknown as { __ztCache?: Map<string, { at: number; value: unknown }> };
const cache = (g.__ztCache ||= new Map());

export function invalidateAccessCache() {
  cache.clear();
}

async function cached<T>(key: string, load: () => Promise<T>, ttl = TTL): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const value = await load();
  if (cache.size > 5000) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function contextFor(app: ZtApp): Promise<Ctx> {
  const [ctx, rules] = await Promise.all([
    appContext(app),
    sql('SELECT * FROM public.zt_gateway_rules WHERE user_id = $1 AND enabled AND (app_id IS NULL OR app_id = $2) ORDER BY priority, created_at', [app.userId, app.id]),
  ]);
  return { app, ...ctx, rules: rules.map(mapRule) };
}

export function contextById(appId: string): Promise<Ctx | null> {
  return cached(`app:${appId}`, async () => {
    const app = await loadApp(appId);
    return app ? contextFor(app) : null;
  });
}

export function contextByGateway(token: string): Promise<Ctx | null> {
  if (!/^vhg_[0-9a-f]{48}$/.test(token)) return Promise.resolve(null);
  const hash = hashSecret(token);
  return cached(`gw:${hash}`, async () => {
    const row = await one('SELECT * FROM public.zt_apps WHERE gateway_hash = $1', [hash]);
    return row ? contextFor(mapApp(row)) : null;
  });
}

export async function verifyServiceToken(owner: string, clientId: string, secret: string): Promise<{ id: string; name: string } | null> {
  if (!/^vh_[0-9a-f]{24}$/.test(clientId) || !/^vht_[0-9a-f]{48}$/.test(secret)) return null;
  const row = await cached(`st:${clientId}`, () =>
    one<{ id: string; user_id: string; name: string; secret_hash: string; expires_at: Date | null; revoked: boolean }>(
      'SELECT id, user_id, name, secret_hash, expires_at, revoked FROM public.zt_service_tokens WHERE client_id = $1',
      [clientId],
    ),
  );
  if (!row || row.user_id !== owner || row.revoked) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
  if (!sameSecret(hashSecret(secret), row.secret_hash)) return null;
  void cached(`st-used:${row.id}`, () => sql('UPDATE public.zt_service_tokens SET last_used_at = now() WHERE id = $1', [row.id]).then(() => true), 60_000).catch(() => undefined);
  return { id: row.id, name: row.name };
}

export type AccessCheck = { allowed: boolean; email?: string; service?: string; reason: string; bypass?: boolean };

export async function checkAccess(
  ctx: Ctx,
  input: { ip: string; session?: string; clientId?: string; clientSecret?: string },
): Promise<AccessCheck> {
  if (!ctx.app.enabled) return { allowed: false, reason: 'This application is disabled' };
  if (input.clientId || input.clientSecret) {
    const token = await verifyServiceToken(ctx.app.userId, input.clientId || '', input.clientSecret || '');
    if (!token) return { allowed: false, reason: 'Invalid service token' };
    const v = evaluateAccess(ctx.policies, { ip: input.ip, serviceTokenId: token.id }, ctx.groups);
    return { allowed: v.allowed, service: token.name, reason: v.reason };
  }
  if (input.session && /^vhs_[0-9a-f]{48}$/.test(input.session)) {
    const hash = hashSecret(input.session);
    const s = await cached(`ss:${hash}`, async () => {
      const row = await one<{ email: string; method: string; app_id: string; expires_at: Date }>(
        `UPDATE public.zt_sessions SET last_seen_at = now()
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
         RETURNING email, method, app_id, expires_at`,
        [hash],
      );
      return row;
    });
    if (s && s.app_id === ctx.app.id && new Date(s.expires_at).getTime() > Date.now()) {
      const v = evaluateAccess(ctx.policies, { email: s.email, ip: input.ip, mfa: s.method === 'portal_mfa' }, ctx.groups);
      return { allowed: v.allowed, email: s.email, reason: v.reason };
    }
  }
  const bypass = evaluateAccess(ctx.policies, { ip: input.ip }, ctx.groups);
  if (bypass.allowed) return { allowed: true, bypass: true, reason: bypass.reason };
  return { allowed: false, reason: 'Sign in required' };
}

export async function createOtp(app: ZtApp, email: string): Promise<string> {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await sql(`DELETE FROM public.zt_challenges WHERE expires_at < now() OR (app_id = $1 AND email = $2 AND kind = 'otp')`, [app.id, email]);
  await sql(
    `INSERT INTO public.zt_challenges (app_id, kind, email, secret_hash, expires_at) VALUES ($1, 'otp', $2, $3, now() + interval '10 minutes')`,
    [app.id, email, hashSecret(`${app.id}:${email}:${code}`)],
  );
  return code;
}

export async function consumeOtp(app: ZtApp, email: string, code: string): Promise<boolean> {
  const row = await one<{ id: string; secret_hash: string }>(
    `UPDATE public.zt_challenges SET attempts = attempts + 1
     WHERE app_id = $1 AND email = $2 AND kind = 'otp' AND expires_at > now() AND attempts < 5
     RETURNING id, secret_hash`,
    [app.id, email],
  );
  if (!row || !sameSecret(hashSecret(`${app.id}:${email}:${code}`), row.secret_hash)) return false;
  const gone = await one('DELETE FROM public.zt_challenges WHERE id = $1 RETURNING id', [row.id]);
  return Boolean(gone);
}

export async function issueLoginCode(ctx: Ctx, who: { email: string; method: string; ip: string; state: string }): Promise<{ code: string; verdict: Verdict } | { code: null; verdict: Verdict }> {
  const verdict = evaluateAccess(ctx.policies, { email: who.email, ip: who.ip, mfa: who.method === 'portal_mfa' }, ctx.groups);
  await logEvent({
    userId: ctx.app.userId,
    appId: ctx.app.id,
    kind: 'login',
    outcome: verdict.allowed ? 'allowed' : 'denied',
    actor: who.email,
    ip: who.ip,
    detail: verdict.reason,
  });
  if (!verdict.allowed) return { code: null, verdict };
  const code = newSecret('vhc');
  await sql(
    `INSERT INTO public.zt_challenges (app_id, kind, email, method, secret_hash, state, expires_at)
     VALUES ($1, 'code', $2, $3, $4, $5, now() + interval '2 minutes')`,
    [ctx.app.id, who.email, who.method, hashSecret(code), who.state],
  );
  return { code, verdict };
}

export async function exchangeLoginCode(app: ZtApp, input: { code: string; state: string; ip: string; userAgent: string }) {
  if (!/^vhc_[0-9a-f]{48}$/.test(input.code)) return null;
  const row = await one<{ email: string; method: string; state: string }>(
    `DELETE FROM public.zt_challenges WHERE app_id = $1 AND kind = 'code' AND secret_hash = $2 AND expires_at > now()
     RETURNING email, method, state`,
    [app.id, hashSecret(input.code)],
  );
  if (!row || !input.state || !sameSecret(row.state, input.state)) return null;
  return createSession(app, { email: row.email, method: row.method, ip: input.ip, userAgent: input.userAgent });
}

export async function createSession(app: ZtApp, who: { email: string; method: string; ip: string; userAgent: string }) {
  const session = newSecret('vhs');
  const expiresAt = new Date(Date.now() + app.sessionMinutes * 60_000);
  await sql(
    `INSERT INTO public.zt_sessions (user_id, app_id, email, method, token_hash, ip, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [app.userId, app.id, who.email, who.method, hashSecret(session), who.ip.slice(0, 64), who.userAgent.slice(0, 300), expiresAt],
  );
  return { session, email: who.email, expiresAt: expiresAt.toISOString(), maxAge: app.sessionMinutes * 60 };
}

export async function endSession(app: ZtApp, session: string) {
  await sql('UPDATE public.zt_sessions SET revoked_at = now() WHERE app_id = $1 AND token_hash = $2', [app.id, hashSecret(session)]);
  cache.delete(`ss:${hashSecret(session)}`);
}
