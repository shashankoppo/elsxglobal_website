/** Browser-side sign-in flow shared by the login, identity provider, and launcher routes. */

import { cookies } from 'next/headers';
import { deploymentSiteOrigin, publishedSiteOrigin } from '@/lib/platform/publicSite';
import { newSecret, one, sql, logEvent } from './db';
import { notifyOwner } from './notify';
import { describeAgent } from './policy';
import {
  createSession,
  evaluatePerson,
  issueLoginCode,
  orgBlock,
  peekChallenge,
  putChallenge,
  recordLogin,
  registerDevice,
  takeChallenge,
  type Ctx,
  type SessionContext,
} from './runtime';
import { loadApp } from './store';

export type FlowTarget = { state: string; oidc: string; launcher?: boolean };
export type Pending = { context: SessionContext; target: FlowTarget; flow: string; mode: 'resume' | 'purpose' | 'request'; policyId?: string };
export type OidcRequest = { redirectUri: string; clientState: string; nonce: string; challenge: string; scope: string; flow: string };
export type FlowResult =
  | { redirect: string }
  | { session: string; expiresAt: string }
  | { step: 'purpose' | 'request'; ticket: string; email: string; pending?: boolean }
  | { denied: string };

const secure = deploymentSiteOrigin().startsWith('https://');

export function readCookie(name: string): string {
  return cookies().get(name)?.value || '';
}

export function writeCookie(name: string, value: string, maxAge: number) {
  cookies().set(name, value, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge });
}

function ensureCookie(name: string, prefix: string, maxAge: number): string {
  const current = readCookie(name);
  if (new RegExp(`^${prefix}_[0-9a-f]{48}$`).test(current)) return current;
  const value = newSecret(prefix);
  writeCookie(name, value, maxAge);
  return value;
}

export const deviceKey = () => ensureCookie('vh_device', 'vhd', 365 * 86_400);
export const flowKey = () => ensureCookie('vh_flow', 'vhf', 3600);

export function countryFrom(headers: Headers): string {
  const c = (headers.get('cf-ipcountry') || '').toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1' ? c : '';
}

export async function identify(ctx: Ctx, request: Request, email: string, ip: string, base: SessionContext): Promise<SessionContext> {
  const ua = request.headers.get('user-agent') || '';
  const deviceId = await registerDevice(ctx, email, deviceKey(), ip, ua);
  return { ...base, deviceId: deviceId || undefined, os: describeAgent(ua).os, country: countryFrom(request.headers) };
}

export async function holdPending(ctx: Ctx, email: string, method: string, pending: Omit<Pending, 'flow'>): Promise<string> {
  return putChallenge('pending', { appId: ctx.app.id, email, method, context: { ...pending, flow: flowKey() }, minutes: 10 });
}

export async function takePending(ctx: Ctx, ticket: string) {
  const row = await takeChallenge<Pending>('pending', ticket, ctx.app.id);
  const flow = readCookie('vh_flow');
  if (!row || !flow || row.context.flow !== flow) return null;
  return row;
}

export async function finishLogin(ctx: Ctx, request: Request, who: { email: string; method: string; ip: string; context: SessionContext; target: FlowTarget; reused?: boolean }): Promise<FlowResult> {
  if (who.target.launcher && ctx.settings.config.launcher && ctx.settings.slug) {
    const blocked = orgBlock(ctx, who.ip, who.email);
    if (blocked) return { denied: blocked };
    const minutes = Math.min(ctx.settings.sessionMinutes, 1440);
    await recordLogin(ctx, who.email, who.method, who.ip, who.context);
    writeCookie('vh_launcher', await putChallenge('launcher', { appId: ctx.app.id, email: who.email, method: who.method, context: who.context, minutes }), minutes * 60);
    return { redirect: `/access-login/apps?team=${ctx.settings.slug}` };
  }
  const verdict = await evaluatePerson(ctx, who);
  if (verdict.needsApproval) {
    const existing = await one(`SELECT id FROM public.zt_requests WHERE app_id = $1 AND email = $2 AND status = 'pending'`, [ctx.app.id, who.email]);
    const ticket = await holdPending(ctx, who.email, who.method, { context: who.context, target: who.target, mode: 'request', policyId: verdict.policyId || undefined });
    return { step: 'request', ticket, email: who.email, pending: Boolean(existing) };
  }
  const policy = ctx.policies.find((p) => p.id === verdict.policyId);
  if (verdict.allowed && policy?.rules.justification && !who.context.purpose) {
    const ticket = await holdPending(ctx, who.email, who.method, { context: who.context, target: who.target, mode: 'purpose' });
    return { step: 'purpose', ticket, email: who.email };
  }

  const { state, oidc } = who.target;
  const issued = await issueLoginCode(ctx, { email: who.email, method: who.method, ip: who.ip, state: state || 'device', context: who.context });
  if (!issued.code) return { denied: issued.verdict.reason };

  if (!who.reused && ctx.settings.config.launcher && ctx.settings.slug) {
    const previous = readCookie('vh_launcher');
    if (previous) await takeChallenge('launcher', previous);
    const { purpose: _p, policy: _q, minutes: _m, ...shared } = who.context;
    const token = await putChallenge('launcher', { appId: ctx.app.id, email: who.email, method: who.method, context: shared, minutes: Math.min(ctx.settings.sessionMinutes, 1440) });
    writeCookie('vh_launcher', token, Math.min(ctx.settings.sessionMinutes, 1440) * 60);
  }

  if (ctx.app.kind === 'saas') {
    await takeChallenge('code', issued.code, ctx.app.id);
    const req = await takeChallenge<OidcRequest>('oidc', oidc, ctx.app.id);
    if (!req || req.state !== 'request' || req.context.flow !== readCookie('vh_flow')) return { denied: 'This sign-in request expired' };
    const code = await putChallenge('oidc', {
      appId: ctx.app.id,
      email: who.email,
      method: who.method,
      state: 'grant',
      context: { ...req.context, identity: { ...issued.context, ip: who.ip } },
      minutes: 2,
    });
    const target = new URL(req.context.redirectUri);
    target.searchParams.set('code', code);
    if (req.context.clientState) target.searchParams.set('state', req.context.clientState);
    return { redirect: target.toString() };
  }
  if (state && ctx.app.publicUrl && (ctx.app.kind === 'web' || ctx.app.kind === 'api')) {
    const target = new URL('/__vh/callback', ctx.app.publicUrl);
    target.searchParams.set('code', issued.code);
    target.searchParams.set('state', state);
    return { redirect: target.toString() };
  }
  await takeChallenge('code', issued.code, ctx.app.id);
  const session = await createSession(ctx.app, { email: who.email, method: who.method, ip: who.ip, userAgent: request.headers.get('user-agent') || '', context: issued.context });
  return { session: session.session, expiresAt: session.expiresAt };
}

export async function submitRequest(ctx: Ctx, email: string, policyId: string, reason: string, ip: string) {
  const existing = await one(`SELECT id FROM public.zt_requests WHERE app_id = $1 AND email = $2 AND status = 'pending'`, [ctx.app.id, email]);
  if (existing) return;
  await sql(`INSERT INTO public.zt_requests (user_id, app_id, policy_id, email, reason, ip) VALUES ($1, $2, $3, $4, $5, $6)`, [ctx.app.userId, ctx.app.id, policyId, email, reason, ip.slice(0, 64)]);
  await logEvent({ userId: ctx.app.userId, appId: ctx.app.id, kind: 'approval', outcome: 'info', actor: email, ip, detail: `Requested access: ${reason}` });
  if (ctx.settings.config.notifyRequests) {
    void notifyOwner(ctx.app.userId, ctx.settings, `Access request for ${ctx.app.name}`, [
      `${email} requested access to ${ctx.app.name}.`,
      `Reason: ${reason}`,
      `Review it in your Zero Trust console: ${publishedSiteOrigin()}/portal/zero-trust`,
    ]);
  }
}

export async function launcherSession(owner: string) {
  const token = readCookie('vh_launcher');
  if (!token) return null;
  const row = await peekChallenge<SessionContext>('launcher', token);
  if (!row) return null;
  const app = await loadApp(row.app_id);
  if (!app || app.userId !== owner) return null;
  return row;
}
