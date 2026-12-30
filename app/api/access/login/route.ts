import { err, ok } from '@/lib/core/api-response';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { createUserScopedClient } from '@/lib/supabase/server';
import { logEvent } from '@/lib/zerotrust/db';
import { finishLogin, flowKey, holdPending, identify, launcherSession, submitRequest, takePending, type FlowResult, type FlowTarget } from '@/lib/zerotrust/flow';
import { authorizeUrl, pkce } from '@/lib/zerotrust/idp';
import { escapeHtml } from '@/lib/zerotrust/notify';
import { emailMaySignIn, isEmail } from '@/lib/zerotrust/policy';
import { consumeOtp, contextById, createOtp, isLockedOut, loginMethod, orgBlock, putChallenge, type Ctx } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function portalUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email || !data.user.email_confirmed_at) return null;
  let mfa = false;
  try {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') return null;
    mfa = aal.data?.currentLevel === 'aal2';
  } catch {
    mfa = false;
  }
  return { email: data.user.email.toLowerCase(), mfa };
}

function methods(ctx: Ctx) {
  return {
    otp: ctx.settings.allowEmailOtp && ctx.app.config.allowOtp,
    portal: ctx.settings.allowPortalLogin && ctx.app.config.allowPortal,
  };
}

function respond(result: FlowResult) {
  if ('denied' in result) {
    const shown = /blocked|lockdown|expired/i.test(result.denied) ? `${result.denied}.` : 'Your account does not have access to this application.';
    return err('FORBIDDEN', shown, { status: 403 });
  }
  return ok(result);
}

export async function GET(request: Request) {
  const appId = new URL(request.url).searchParams.get('app') || '';
  if (!UUID_RE.test(appId)) return err('NOT_FOUND', 'Application not found.', { status: 404 });
  try {
    const ctx = await contextById(appId);
    if (!ctx || !ctx.app.enabled || ctx.app.kind === 'bookmark') return err('NOT_FOUND', 'Application not found.', { status: 404 });
    const m = methods(ctx);
    const [user, shared] = await Promise.all([m.portal ? portalUser() : null, ctx.settings.config.launcher ? launcherSession(ctx.app.userId) : null]);
    const c = ctx.settings.config;
    return ok({
      name: ctx.app.name,
      description: ctx.app.config.description,
      team: ctx.settings.teamName,
      host: ctx.app.publicUrl ? new URL(ctx.app.publicUrl).host : '',
      otp: m.otp,
      portal: m.portal,
      idps: ctx.idps.map((i) => ({ id: i.id, name: i.name, provider: i.provider })),
      autoRedirect: ctx.app.config.autoRedirect,
      signedInAs: user?.email || null,
      continueAs: shared?.email || null,
      lockdown: c.lockdown,
      brand: { color: c.brandColor, logo: c.brandLogo, message: c.loginMessage, support: c.supportUrl },
    });
  } catch {
    return err('UNAVAILABLE', 'Sign-in is unavailable right now.', { status: 503 });
  }
}

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-login:${ip}`, { limit: 30, windowMs: 60_000 }).ok) {
    return err('RATE_LIMITED', 'Too many attempts. Wait a minute and try again.', { status: 429 });
  }
  if (!request.headers.get('content-type')?.includes('application/json')) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>;
  const appId = String(body.app || '');
  const state = String(body.state || '');
  const oidc = String(body.oidc || '');
  const action = String(body.action || '');
  const email = String(body.email || '').trim().toLowerCase();
  if (!UUID_RE.test(appId)) return err('NOT_FOUND', 'Application not found.', { status: 404 });
  if (state && !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return err('BAD_REQUEST', 'This sign-in link is invalid.', { status: 400 });
  const target: FlowTarget = { state, oidc: oidc.slice(0, 60), launcher: body.launcher === true };

  try {
    const ctx = await contextById(appId);
    if (!ctx || !ctx.app.enabled || ctx.app.kind === 'bookmark') return err('NOT_FOUND', 'Application not found.', { status: 404 });
    const blocked = orgBlock(ctx, ip);
    if (blocked) return err('FORBIDDEN', `${blocked}.`, { status: 403 });
    if (await isLockedOut(ctx, ip)) return err('RATE_LIMITED', 'Sign-in from this network is temporarily locked after repeated failures.', { status: 429 });
    const m = methods(ctx);

    const finish = async (who: string, method: string, mfa = false) => {
      const context = await identify(ctx, request, who, ip, { mfa });
      return respond(await finishLogin(ctx, request, { email: who, method, ip, context, target }));
    };

    if (action === 'send_code') {
      if (!m.otp) return err('FORBIDDEN', 'Email codes are turned off.', { status: 403 });
      if (!isEmail(email)) return err('BAD_REQUEST', 'Enter a valid email address.', { status: 400 });
      const perEmail = consumeRateLimit(`zt-otp:${appId}:${email}`, { limit: 3, windowMs: 10 * 60_000 });
      const perOwner = consumeRateLimit(`zt-otp-owner:${ctx.app.userId}`, { limit: 60, windowMs: 60 * 60_000 });
      if (!perEmail.ok || !perOwner.ok) return err('RATE_LIMITED', 'Too many codes requested. Try again later.', { status: 429 });
      if (!orgBlock(ctx, ip, email) && emailMaySignIn(ctx.policies, email, ctx.groups, ctx.lists)) {
        const code = await createOtp(ctx.app, email);
        const { deliverImmediateMail } = await import('@/lib/mail/immediate');
        const sent = await deliverImmediateMail({
          to: email,
          subject: `${code} is your sign-in code for ${ctx.app.name}`,
          text: `Your sign-in code for ${ctx.app.name} is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
          html: `<p>Your sign-in code for <strong>${escapeHtml(ctx.app.name)}</strong> is</p><p style="font-size:28px;letter-spacing:6px;font-weight:700">${code}</p><p>It expires in 10 minutes. If you did not request it, ignore this email.</p>`,
        }, { template: 'zt_otp', body: '[sign-in code omitted]' });
        if (!sent.ok) return err('UNAVAILABLE', 'The sign-in code could not be sent. Try again shortly.', { status: 503 });
      }
      return ok({ sent: true });
    }
    if (action === 'verify_code') {
      if (!m.otp) return err('FORBIDDEN', 'Email codes are turned off.', { status: 403 });
      const code = String(body.code || '').trim();
      if (!isEmail(email) || !/^\d{6}$/.test(code) || !(await consumeOtp(ctx.app, email, code))) {
        await logEvent({ userId: ctx.app.userId, appId, kind: 'login', outcome: 'denied', actor: email.slice(0, 254), ip, detail: 'Wrong or expired sign-in code' });
        return err('UNAUTHORIZED', 'That code is wrong or has expired.', { status: 401 });
      }
      return finish(email, 'otp');
    }
    if (action === 'portal') {
      if (!m.portal) return err('FORBIDDEN', 'Account sign-in is turned off.', { status: 403 });
      const user = await portalUser();
      if (!user) return err('UNAUTHORIZED', 'Sign in to your account first.', { status: 401 });
      return finish(user.email, user.mfa ? 'portal_mfa' : 'portal', user.mfa);
    }
    if (action === 'idp') {
      const idp = ctx.idps.find((i) => i.id === String(body.idp || ''));
      if (!idp) return err('NOT_FOUND', 'That sign-in option is unavailable.', { status: 404 });
      const p = pkce();
      const token = await putChallenge('idp', { appId, context: { idp: idp.id, verifier: p.verifier, nonce: p.nonce, target, flow: flowKey() }, minutes: 10 });
      try {
        return ok({ redirect: await authorizeUrl(idp, token, p) });
      } catch {
        return err('UNAVAILABLE', 'The identity provider could not be reached.', { status: 503 });
      }
    }
    if (action === 'continue') {
      const shared = ctx.settings.config.launcher ? await launcherSession(ctx.app.userId) : null;
      if (!shared) return err('UNAUTHORIZED', 'Sign in again.', { status: 401 });
      const kind = loginMethod(shared.method);
      if ((kind === 'otp' && !m.otp) || (kind === 'portal' && !m.portal)) return err('FORBIDDEN', 'This application needs a different sign-in method.', { status: 403 });
      const context = await identify(ctx, request, shared.email, ip, shared.context);
      return respond(await finishLogin(ctx, request, { email: shared.email, method: shared.method, ip, context, target, reused: true }));
    }
    if (action === 'resume' || action === 'purpose' || action === 'request') {
      const pending = await takePending(ctx, String(body.ticket || ''));
      if (!pending || pending.context.mode !== action) return err('UNAUTHORIZED', 'This sign-in expired. Start again.', { status: 401 });
      const p = pending.context;
      if (action === 'resume') return respond(await finishLogin(ctx, request, { email: pending.email, method: pending.method, ip, context: p.context, target: p.target }));
      const reason = String(body.reason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 240);
      if (reason.length < 5) {
        const ticket = await holdPending(ctx, pending.email, pending.method, p);
        return ok({ step: action, ticket, email: pending.email, error: 'Write at least 5 characters.' });
      }
      if (action === 'purpose') {
        return respond(await finishLogin(ctx, request, { email: pending.email, method: pending.method, ip, context: { ...p.context, purpose: reason }, target: p.target }));
      }
      if (!p.policyId) return err('BAD_REQUEST', 'This request is invalid.', { status: 400 });
      await submitRequest(ctx, pending.email, p.policyId, reason, ip);
      return ok({ requested: true });
    }
    return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
  } catch {
    return err('UNAVAILABLE', 'Sign-in is unavailable right now.', { status: 503 });
  }
}
