import crypto from 'crypto';
import { hashSecret, logEvent, newSecret, one, sameSecret, sql } from '@/lib/zerotrust/db';
import { notifyOwner } from '@/lib/zerotrust/notify';
import {
  cleanIps,
  cleanTags,
  describeAgent,
  evaluateAccess,
  ipMatches,
  type GatewayRule,
  type Group,
  type Identity,
  type LoginMethod,
  type Policy,
  type Verdict,
  type ZtList,
} from '@/lib/zerotrust/policy';
import { appContext, loadApp, mapApp, mapRule, type ZtApp, type ZtIdp, type ZtSettings } from '@/lib/zerotrust/store';

export type Ctx = { app: ZtApp; policies: Policy[]; groups: Group[]; settings: ZtSettings; rules: GatewayRule[]; lists: ZtList[]; idps: ZtIdp[] };

export type SessionContext = {
  mfa?: boolean;
  country?: string;
  idpGroups?: string[];
  deviceId?: string;
  os?: string;
  purpose?: string;
  policy?: string;
  minutes?: number;
  idp?: string;
  name?: string;
  ip?: string;
};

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

function expandRule(rule: GatewayRule, lists: ZtList[]): GatewayRule {
  if (!rule.match.ipLists.length) return rule;
  const extra = lists.filter((l) => l.kind === 'ip' && rule.match.ipLists.includes(l.id)).flatMap((l) => l.items);
  const ips = [...rule.match.ips, ...extra];
  // An empty list must not widen the rule to every address.
  return { ...rule, match: { ...rule.match, ips: ips.length ? ips : ['255.255.255.255/32'] } };
}

async function contextFor(app: ZtApp): Promise<Ctx> {
  const [ctx, rules] = await Promise.all([
    appContext(app),
    sql('SELECT * FROM public.zt_gateway_rules WHERE user_id = $1 AND enabled AND (app_id IS NULL OR app_id = $2) ORDER BY priority, created_at', [app.userId, app.id]),
  ]);
  return { app, ...ctx, rules: rules.map((r) => expandRule(mapRule(r), ctx.lists)) };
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

export function loginMethod(method: string): LoginMethod {
  if (method.startsWith('sso')) return 'sso';
  if (method.startsWith('portal')) return 'portal';
  return 'otp';
}

export function orgBlock(ctx: Ctx, ip: string, email = ''): string | null {
  const c = ctx.settings.config;
  if (c.lockdown) return 'Emergency lockdown is on';
  const lists = ctx.lists.filter((l) => c.blockedLists.includes(l.id));
  const ips = [...c.blockedIps, ...lists.filter((l) => l.kind === 'ip').flatMap((l) => l.items)];
  if (ips.length && ipMatches(ip, ips)) return 'This IP address is blocked';
  if (email) {
    const e = email.toLowerCase();
    const domain = e.split('@')[1] || '';
    if (c.blockedEmails.includes(e) || c.blockedDomains.includes(domain)) return 'This account is blocked';
    if (lists.some((l) => (l.kind === 'email' && l.items.includes(e)) || (l.kind === 'domain' && l.items.includes(domain)))) return 'This account is blocked';
  }
  return null;
}

export async function isLockedOut(ctx: Ctx, ip: string): Promise<boolean> {
  const { lockoutThreshold, lockoutMinutes } = ctx.settings.config;
  if (!lockoutThreshold || !ip) return false;
  const row = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.zt_events
     WHERE user_id = $1 AND ip = $2 AND kind = 'login' AND outcome = 'denied' AND created_at > now() - ($3 || ' minutes')::interval`,
    [ctx.app.userId, ip, String(lockoutMinutes)],
  );
  return (row?.n || 0) >= lockoutThreshold;
}

type Person = { blocked: boolean; device: string; approvals: string[] };

async function loadPerson(ctx: Ctx, email: string, deviceId?: string): Promise<Person> {
  const needsApproval = ctx.policies.some((p) => p.rules.approval);
  const [user, device, approvals] = await Promise.all([
    one<{ status: string }>('SELECT status FROM public.zt_users WHERE user_id = $1 AND email = $2', [ctx.app.userId, email]),
    deviceId ? one<{ status: string }>('SELECT status FROM public.zt_devices WHERE id = $1 AND user_id = $2 AND email = $3', [deviceId, ctx.app.userId, email]) : null,
    needsApproval
      ? sql<{ policy_id: string }>(
          `SELECT policy_id FROM public.zt_requests WHERE app_id = $1 AND email = $2 AND status = 'approved' AND expires_at > now() AND policy_id IS NOT NULL`,
          [ctx.app.id, email],
        )
      : [],
  ]);
  return { blocked: user?.status === 'blocked', device: device?.status || '', approvals: approvals.map((a) => a.policy_id) };
}

export async function evaluatePerson(ctx: Ctx, who: { email: string; method: string; ip: string; context: SessionContext; country?: string }): Promise<Verdict> {
  const deny = (reason: string): Verdict => ({ allowed: false, policyId: null, policyName: '', reason });
  const blocked = orgBlock(ctx, who.ip, who.email);
  if (blocked) return deny(blocked);
  const c = who.context;
  if (c.idp && !ctx.idps.some((i) => i.id === c.idp)) return deny('This identity provider is no longer enabled');
  const person = await cached(`p:${ctx.app.id}:${who.email}:${c.deviceId || ''}`, () => loadPerson(ctx, who.email, c.deviceId));
  if (person.blocked) return deny('This account is blocked');
  if (person.device === 'blocked') return deny('This device is blocked');
  const identity: Identity = {
    email: who.email,
    ip: who.ip,
    mfa: who.method === 'portal_mfa' || c.mfa === true,
    method: loginMethod(who.method),
    country: who.country || c.country,
    idpGroups: c.idpGroups || [],
    deviceApproved: person.device === 'approved',
    os: c.os,
    approvals: person.approvals,
  };
  return evaluateAccess(ctx.policies, identity, ctx.groups, ctx.lists);
}

export async function verifyServiceToken(owner: string, clientId: string, secret: string, ip = ''): Promise<{ id: string; name: string } | null> {
  if (!/^vh_[0-9a-f]{24}$/.test(clientId) || !/^vht_[0-9a-f]{48}$/.test(secret)) return null;
  const row = await cached(`st:${clientId}`, () =>
    one<{ id: string; user_id: string; name: string; secret_hash: string; expires_at: Date | null; revoked: boolean; allowed_ips: unknown }>(
      'SELECT id, user_id, name, secret_hash, expires_at, revoked, allowed_ips FROM public.zt_service_tokens WHERE client_id = $1',
      [clientId],
    ),
  );
  if (!row || row.user_id !== owner || row.revoked) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
  if (!sameSecret(hashSecret(secret), row.secret_hash)) return null;
  const allowed = cleanIps(row.allowed_ips);
  if (allowed.length && !ipMatches(ip, allowed)) return null;
  void cached(`st-used:${row.id}`, () => sql('UPDATE public.zt_service_tokens SET last_used_at = now() WHERE id = $1', [row.id]).then(() => true), 60_000).catch(() => undefined);
  return { id: row.id, name: row.name };
}

export type AccessCheck = {
  allowed: boolean;
  email?: string;
  service?: string;
  reason: string;
  bypass?: boolean;
  claims?: Record<string, unknown>;
};

type SessionRow = { id: string; email: string; method: string; app_id: string; expires_at: Date; ip: string; user_agent: string; context: SessionContext };

export async function checkAccess(
  ctx: Ctx,
  input: { ip: string; session?: string; clientId?: string; clientSecret?: string; userAgent?: string; country?: string },
): Promise<AccessCheck> {
  if (!ctx.app.enabled) return { allowed: false, reason: 'This application is disabled' };
  const blocked = orgBlock(ctx, input.ip);
  if (blocked) return { allowed: false, reason: blocked };
  if (input.clientId || input.clientSecret) {
    const token = await verifyServiceToken(ctx.app.userId, input.clientId || '', input.clientSecret || '', input.ip);
    if (!token) return { allowed: false, reason: 'Invalid service token' };
    const v = evaluateAccess(ctx.policies, { ip: input.ip, serviceTokenId: token.id, country: input.country }, ctx.groups, ctx.lists);
    return { allowed: v.allowed, service: token.name, reason: v.reason, claims: v.allowed ? { sub: `service:${token.id}`, service: token.name, policy: v.policyName } : undefined };
  }
  if (input.session && /^vhs_[0-9a-f]{48}$/.test(input.session)) {
    const hash = hashSecret(input.session);
    const cfg = ctx.app.config;
    const s = await cached(`ss:${hash}`, () =>
      one<SessionRow>(
        `UPDATE public.zt_sessions SET last_seen_at = now()
         WHERE token_hash = $1 AND app_id = $2 AND revoked_at IS NULL AND expires_at > now()
           AND ($3::int = 0 OR last_seen_at > now() - make_interval(mins => $3::int))
         RETURNING id, email, method, app_id, expires_at, ip, user_agent, context`,
        [hash, ctx.app.id, cfg.idleMinutes],
      ),
    );
    if (s && s.app_id === ctx.app.id && new Date(s.expires_at).getTime() > Date.now()) {
      if (cfg.bindIp && s.ip !== input.ip.slice(0, 64)) return { allowed: false, email: s.email, reason: 'Session is bound to another IP address' };
      if (cfg.bindAgent && input.userAgent !== undefined && s.user_agent !== input.userAgent.slice(0, 300)) {
        return { allowed: false, email: s.email, reason: 'Session is bound to another browser' };
      }
      const context = s.context || {};
      const v = await evaluatePerson(ctx, { email: s.email, method: s.method, ip: input.ip, context, country: input.country });
      return {
        allowed: v.allowed,
        email: s.email,
        reason: v.reason,
        claims: v.allowed
          ? { sub: s.email, email: s.email, sid: s.id, amr: [loginMethod(s.method)], groups: context.idpGroups || [], policy: v.policyName, country: context.country || undefined }
          : undefined,
      };
    }
  }
  const bypass = evaluateAccess(ctx.policies, { ip: input.ip, country: input.country }, ctx.groups, ctx.lists);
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

export type ChallengeKind = 'code' | 'pending' | 'idp' | 'oidc' | 'launcher';
export type Challenge<T = Record<string, unknown>> = { app_id: string; email: string; method: string; state: string; context: T };

export async function putChallenge(kind: ChallengeKind, input: { appId: string; email?: string; method?: string; state?: string; context?: object; minutes: number }): Promise<string> {
  const token = newSecret(kind === 'code' ? 'vhc' : 'vhx');
  await sql(
    `INSERT INTO public.zt_challenges (app_id, kind, email, method, secret_hash, state, context, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() + ($8 || ' minutes')::interval)`,
    [input.appId, kind, input.email || '', input.method || 'otp', hashSecret(token), input.state || '', JSON.stringify(input.context || {}), String(input.minutes)],
  );
  return token;
}

export async function takeChallenge<T = Record<string, unknown>>(kind: ChallengeKind, token: string, appId?: string): Promise<Challenge<T> | null> {
  if (!/^vh[cx]_[0-9a-f]{48}$/.test(token)) return null;
  return one<Challenge<T>>(
    `DELETE FROM public.zt_challenges WHERE kind = $1 AND secret_hash = $2 AND expires_at > now() AND ($3::uuid IS NULL OR app_id = $3::uuid)
     RETURNING app_id, email, method, state, context`,
    [kind, hashSecret(token), appId || null],
  );
}

export async function peekChallenge<T = Record<string, unknown>>(kind: ChallengeKind, token: string): Promise<Challenge<T> | null> {
  if (!/^vh[cx]_[0-9a-f]{48}$/.test(token)) return null;
  return one<Challenge<T>>(
    `SELECT app_id, email, method, state, context FROM public.zt_challenges WHERE kind = $1 AND secret_hash = $2 AND expires_at > now()`,
    [kind, hashSecret(token)],
  );
}

/** Records the browser this person signed in from and returns its device id. */
export async function registerDevice(ctx: Ctx, email: string, deviceKey: string, ip: string, userAgent: string): Promise<string> {
  const { os, browser } = describeAgent(userAgent);
  const cfg = ctx.settings.config;
  const row = await one<{ id: string; inserted: boolean; status: string }>(
    `INSERT INTO public.zt_devices (user_id, email, device_hash, name, os, browser, status, last_ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (user_id, email, device_hash) DO UPDATE SET last_seen_at = now(), last_ip = EXCLUDED.last_ip, os = EXCLUDED.os, browser = EXCLUDED.browser
     RETURNING id, status, (xmax = 0) AS inserted`,
    [ctx.app.userId, email, hashSecret(deviceKey), `${browser} on ${os || 'unknown device'}`, os, browser, cfg.deviceApproval === 'auto' ? 'approved' : 'pending', ip.slice(0, 64)],
  );
  if (!row) return '';
  if (row.inserted) {
    await logEvent({ userId: ctx.app.userId, appId: ctx.app.id, kind: 'device', outcome: 'info', actor: email, ip, detail: `New device: ${browser} on ${os || 'unknown'} (${row.status})` });
    if (cfg.notifyNewDevice) {
      void notifyOwner(ctx.app.userId, ctx.settings, `New device for ${email}`, [`${email} signed in to ${ctx.app.name} from a new device (${browser} on ${os || 'unknown'}, ${ip}).`, `Status: ${row.status}.`]);
    }
  }
  return row.id;
}

export async function recordLogin(ctx: Ctx, email: string, method: string, ip: string, c: SessionContext) {
  await sql(
    `INSERT INTO public.zt_users (user_id, email, name, idp_groups, last_method, last_ip, last_country, last_login_at, login_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), 1)
     ON CONFLICT (user_id, email) DO UPDATE SET
       name = CASE WHEN EXCLUDED.name <> '' THEN EXCLUDED.name ELSE public.zt_users.name END,
       idp_groups = CASE WHEN EXCLUDED.last_method LIKE 'sso%' THEN EXCLUDED.idp_groups ELSE public.zt_users.idp_groups END,
       last_method = EXCLUDED.last_method, last_ip = EXCLUDED.last_ip, last_country = EXCLUDED.last_country,
       last_login_at = now(), login_count = public.zt_users.login_count + 1`,
    [ctx.app.userId, email, (c.name || '').slice(0, 120), JSON.stringify(cleanTags(c.idpGroups || [])), method, ip.slice(0, 64), c.country || ''],
  ).catch(() => undefined);
}

export async function issueLoginCode(
  ctx: Ctx,
  who: { email: string; method: string; ip: string; state: string; context?: SessionContext },
): Promise<{ code: string | null; verdict: Verdict; context: SessionContext }> {
  const context: SessionContext = { ...(who.context || {}) };
  const verdict = await evaluatePerson(ctx, { email: who.email, method: who.method, ip: who.ip, context });
  await logEvent({
    userId: ctx.app.userId,
    appId: ctx.app.id,
    kind: 'login',
    outcome: verdict.allowed ? 'allowed' : verdict.needsApproval ? 'info' : 'denied',
    actor: who.email,
    ip: who.ip,
    detail: context.purpose ? `${verdict.reason}. Purpose: ${context.purpose}` : verdict.reason,
  });
  if (!verdict.allowed) return { code: null, verdict, context };
  const policy = ctx.policies.find((p) => p.id === verdict.policyId);
  context.policy = verdict.policyName;
  context.minutes = policy?.rules.sessionMinutes || ctx.app.sessionMinutes;
  await recordLogin(ctx, who.email, who.method, who.ip, context);
  const code = await putChallenge('code', { appId: ctx.app.id, email: who.email, method: who.method, state: who.state, context, minutes: 2 });
  return { code, verdict, context };
}

export async function exchangeLoginCode(app: ZtApp, input: { code: string; state: string; ip: string; userAgent: string }) {
  if (!/^vhc_[0-9a-f]{48}$/.test(input.code)) return null;
  const row = await takeChallenge<SessionContext>('code', input.code, app.id);
  if (!row || !input.state || !sameSecret(row.state, input.state)) return null;
  return createSession(app, { email: row.email, method: row.method, ip: input.ip, userAgent: input.userAgent, context: row.context });
}

export async function createSession(app: ZtApp, who: { email: string; method: string; ip: string; userAgent: string; context?: SessionContext }) {
  const session = newSecret('vhs');
  const minutes = who.context?.minutes || app.sessionMinutes;
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  await sql(
    `INSERT INTO public.zt_sessions (user_id, app_id, email, method, token_hash, ip, user_agent, expires_at, context)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [app.userId, app.id, who.email, who.method, hashSecret(session), who.ip.slice(0, 64), who.userAgent.slice(0, 300), expiresAt, JSON.stringify(who.context || {})],
  );
  if (app.config.maxSessions) {
    await sql(
      `UPDATE public.zt_sessions SET revoked_at = now() WHERE id IN (
         SELECT id FROM public.zt_sessions WHERE app_id = $1 AND email = $2 AND revoked_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC OFFSET $3)`,
      [app.id, who.email, app.config.maxSessions],
    );
  }
  return { session, email: who.email, expiresAt: expiresAt.toISOString(), maxAge: minutes * 60 };
}

export async function endSession(app: ZtApp, session: string) {
  await sql('UPDATE public.zt_sessions SET revoked_at = now() WHERE app_id = $1 AND token_hash = $2', [app.id, hashSecret(session)]);
  cache.delete(`ss:${hashSecret(session)}`);
}
