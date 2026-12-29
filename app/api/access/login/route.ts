import { err, ok } from '@/lib/core/api-response';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { createUserScopedClient } from '@/lib/supabase/server';
import { emailMaySignIn, isEmail } from '@/lib/zerotrust/policy';
import { consumeOtp, contextById, createOtp, createSession, issueLoginCode } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeHtml(v: string) {
  return v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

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

export async function GET(request: Request) {
  const appId = new URL(request.url).searchParams.get('app') || '';
  if (!UUID_RE.test(appId)) return err('NOT_FOUND', 'Application not found.', { status: 404 });
  try {
    const ctx = await contextById(appId);
    if (!ctx || !ctx.app.enabled) return err('NOT_FOUND', 'Application not found.', { status: 404 });
    const user = ctx.settings.allowPortalLogin ? await portalUser() : null;
    return ok({
      name: ctx.app.name,
      team: ctx.settings.teamName,
      host: ctx.app.publicUrl ? new URL(ctx.app.publicUrl).host : '',
      otp: ctx.settings.allowEmailOtp,
      portal: ctx.settings.allowPortalLogin,
      signedInAs: user?.email || null,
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
  const action = String(body.action || '');
  const email = String(body.email || '').trim().toLowerCase();
  if (!UUID_RE.test(appId)) return err('NOT_FOUND', 'Application not found.', { status: 404 });
  if (state && !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return err('BAD_REQUEST', 'This sign-in link is invalid.', { status: 400 });

  try {
    const ctx = await contextById(appId);
    if (!ctx || !ctx.app.enabled) return err('NOT_FOUND', 'Application not found.', { status: 404 });

    const finish = async (who: string, method: string) => {
      const issued = await issueLoginCode(ctx, { email: who, method, ip, state: state || 'device' });
      if (!issued.code) return err('FORBIDDEN', 'Your account does not have access to this application.', { status: 403 });
      if (state && ctx.app.publicUrl) {
        const target = new URL('/__vh/callback', ctx.app.publicUrl);
        target.searchParams.set('code', issued.code);
        target.searchParams.set('state', state);
        return ok({ redirect: target.toString() });
      }
      const session = await createSession(ctx.app, { email: who, method, ip, userAgent: request.headers.get('user-agent') || '' });
      return ok({ session: session.session, expiresAt: session.expiresAt });
    };

    if (action === 'send_code') {
      if (!ctx.settings.allowEmailOtp) return err('FORBIDDEN', 'Email codes are turned off.', { status: 403 });
      if (!isEmail(email)) return err('BAD_REQUEST', 'Enter a valid email address.', { status: 400 });
      const perEmail = consumeRateLimit(`zt-otp:${appId}:${email}`, { limit: 3, windowMs: 10 * 60_000 });
      const perOwner = consumeRateLimit(`zt-otp-owner:${ctx.app.userId}`, { limit: 60, windowMs: 60 * 60_000 });
      if (!perEmail.ok || !perOwner.ok) return err('RATE_LIMITED', 'Too many codes requested. Try again later.', { status: 429 });
      if (emailMaySignIn(ctx.policies, email, ctx.groups)) {
        const code = await createOtp(ctx.app, email);
        const { deliverMail } = await import('@/lib/mail/transport');
        const sent = await deliverMail({
          to: email,
          subject: `${code} is your sign-in code for ${ctx.app.name}`,
          text: `Your sign-in code for ${ctx.app.name} is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
          html: `<p>Your sign-in code for <strong>${escapeHtml(ctx.app.name)}</strong> is</p><p style="font-size:28px;letter-spacing:6px;font-weight:700">${code}</p><p>It expires in 10 minutes. If you did not request it, ignore this email.</p>`,
        });
        if (!sent.ok) return err('UNAVAILABLE', 'The sign-in code could not be sent. Try again shortly.', { status: 503 });
      }
      return ok({ sent: true });
    }
    if (action === 'verify_code') {
      if (!ctx.settings.allowEmailOtp) return err('FORBIDDEN', 'Email codes are turned off.', { status: 403 });
      const code = String(body.code || '').trim();
      if (!isEmail(email) || !/^\d{6}$/.test(code) || !(await consumeOtp(ctx.app, email, code))) {
        return err('UNAUTHORIZED', 'That code is wrong or has expired.', { status: 401 });
      }
      return finish(email, 'otp');
    }
    if (action === 'portal') {
      if (!ctx.settings.allowPortalLogin) return err('FORBIDDEN', 'Account sign-in is turned off.', { status: 403 });
      const user = await portalUser();
      if (!user) return err('UNAUTHORIZED', 'Sign in to your account first.', { status: 401 });
      return finish(user.email, user.mfa ? 'portal_mfa' : 'portal');
    }
    return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
  } catch {
    return err('UNAVAILABLE', 'Sign-in is unavailable right now.', { status: 503 });
  }
}
