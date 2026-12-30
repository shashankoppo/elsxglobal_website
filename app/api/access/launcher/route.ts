import { err, ok } from '@/lib/core/api-response';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { one, sql } from '@/lib/zerotrust/db';
import { countryFrom, identify, launcherSession, readCookie, writeCookie } from '@/lib/zerotrust/flow';
import { escapeHtml } from '@/lib/zerotrust/notify';
import { emailMaySignIn, evaluateAccess, isEmail, type Policy } from '@/lib/zerotrust/policy';
import { consumeOtp, contextById, createOtp, isLockedOut, loginMethod, orgBlock, putChallenge, recordLogin, takeChallenge, type Ctx } from '@/lib/zerotrust/runtime';
import { mapApp, mapGroup, mapList, mapPolicy, mapSettings, type ZtApp } from '@/lib/zerotrust/store';

export const dynamic = 'force-dynamic';

async function team(slug: string) {
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) return null;
  const row = await one('SELECT * FROM public.zt_settings WHERE slug = $1', [slug]);
  if (!row) return null;
  const settings = mapSettings(row);
  if (!settings.config.launcher) return null;
  const owner = String(row.user_id);
  const apps = (await sql('SELECT * FROM public.zt_apps WHERE user_id = $1 AND enabled ORDER BY name', [owner])).map(mapApp);
  const usable = apps.filter((a) => a.kind !== 'bookmark');
  const anchor = usable.find((a) => !a.config.idpIds.length && a.config.allowPortal) || usable.find((a) => !a.config.idpIds.length) || usable[0];
  return { owner, settings, apps, anchor };
}

function launchUrl(app: ZtApp): string {
  if (app.publicUrl) return app.publicUrl;
  return `/access-login?app=${app.id}`;
}

async function visibleApps(t: NonNullable<Awaited<ReturnType<typeof team>>>, who: NonNullable<Awaited<ReturnType<typeof launcherSession>>>, ip: string, country: string) {
  const [policies, groups, lists, device, user] = await Promise.all([
    sql('SELECT * FROM public.zt_policies WHERE user_id = $1', [t.owner]),
    sql('SELECT * FROM public.zt_groups WHERE user_id = $1', [t.owner]),
    sql('SELECT * FROM public.zt_lists WHERE user_id = $1', [t.owner]),
    who.context.deviceId ? one<{ status: string }>('SELECT status FROM public.zt_devices WHERE id = $1', [who.context.deviceId]) : null,
    one<{ status: string }>('SELECT status FROM public.zt_users WHERE user_id = $1 AND email = $2', [t.owner, who.email]),
  ]);
  if (user?.status === 'blocked' || device?.status === 'blocked') return null;
  const byId = new Map(policies.map((p) => [String(p.id), mapPolicy(p)]));
  const g = groups.map(mapGroup);
  const l = lists.map(mapList);
  const identity = {
    email: who.email,
    ip,
    mfa: who.method === 'portal_mfa' || who.context.mfa === true,
    method: loginMethod(who.method),
    country: country || who.context.country,
    idpGroups: who.context.idpGroups || [],
    deviceApproved: device?.status === 'approved',
    os: who.context.os,
  };
  return t.apps
    .filter((a) => a.launcher)
    .map((a) => ({ a, v: evaluateAccess(a.policyIds.map((id) => byId.get(id)).filter((p): p is Policy => Boolean(p)), identity, g, l) }))
    .filter(({ v }) => v.allowed || v.needsApproval)
    .map(({ a, v }) => ({ id: a.id, name: a.name, kind: a.kind, description: a.config.description, category: a.config.category, url: launchUrl(a), approval: Boolean(v.needsApproval) }));
}

export async function GET(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-launch:${ip}`, { limit: 60, windowMs: 60_000 }).ok) return err('RATE_LIMITED', 'Too many requests.', { status: 429 });
  try {
    const t = await team(new URL(request.url).searchParams.get('team') || '');
    if (!t) return err('NOT_FOUND', 'This app launcher was not found.', { status: 404 });
    const c = t.settings.config;
    const who = await launcherSession(t.owner);
    const apps = who ? await visibleApps(t, who, ip, countryFrom(request.headers)) : null;
    return ok({
      team: t.settings.teamName,
      brand: { color: c.brandColor, logo: c.brandLogo, message: c.loginMessage, support: c.supportUrl },
      anchor: t.anchor?.id || null,
      otp: t.settings.allowEmailOtp && Boolean(t.anchor),
      email: apps ? who!.email : null,
      apps: apps || [],
    });
  } catch {
    return err('UNAVAILABLE', 'The app launcher is unavailable right now.', { status: 503 });
  }
}

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-login:${ip}`, { limit: 30, windowMs: 60_000 }).ok) return err('RATE_LIMITED', 'Too many attempts. Wait a minute and try again.', { status: 429 });
  if (!request.headers.get('content-type')?.includes('application/json')) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>;
  const email = String(body.email || '').trim().toLowerCase();
  try {
    if (body.action === 'logout') {
      const token = readCookie('vh_launcher');
      if (token) await takeChallenge('launcher', token);
      writeCookie('vh_launcher', '', 0);
      return ok({ done: true });
    }
    const t = await team(String(body.team || ''));
    const ctx: Ctx | null = t?.anchor ? await contextById(t.anchor.id) : null;
    if (!t || !ctx) return err('NOT_FOUND', 'This app launcher was not found.', { status: 404 });
    if (!t.settings.allowEmailOtp) return err('FORBIDDEN', 'Email codes are turned off.', { status: 403 });
    const blocked = orgBlock(ctx, ip);
    if (blocked) return err('FORBIDDEN', `${blocked}.`, { status: 403 });
    if (await isLockedOut(ctx, ip)) return err('RATE_LIMITED', 'Sign-in from this network is temporarily locked.', { status: 429 });
    if (!isEmail(email)) return err('BAD_REQUEST', 'Enter a valid email address.', { status: 400 });
    if (body.action === 'send_code') {
      const perEmail = consumeRateLimit(`zt-otp:${ctx.app.id}:${email}`, { limit: 3, windowMs: 10 * 60_000 });
      const perOwner = consumeRateLimit(`zt-otp-owner:${t.owner}`, { limit: 60, windowMs: 60 * 60_000 });
      if (!perEmail.ok || !perOwner.ok) return err('RATE_LIMITED', 'Too many codes requested. Try again later.', { status: 429 });
      const policies = (await sql('SELECT * FROM public.zt_policies WHERE user_id = $1', [t.owner])).map(mapPolicy);
      if (!orgBlock(ctx, ip, email) && emailMaySignIn(policies, email, ctx.groups, ctx.lists)) {
        const code = await createOtp(ctx.app, email);
        const label = t.settings.teamName || 'your apps';
        const { deliverImmediateMail } = await import('@/lib/mail/immediate');
        const sent = await deliverImmediateMail({
          to: email,
          subject: `${code} is your sign-in code for ${label}`,
          text: `Your sign-in code for ${label} is ${code}. It expires in 10 minutes.`,
          html: `<p>Your sign-in code for <strong>${escapeHtml(label)}</strong> is</p><p style="font-size:28px;letter-spacing:6px;font-weight:700">${code}</p><p>It expires in 10 minutes.</p>`,
        }, { template: 'zt_otp', body: '[sign-in code omitted]' });
        if (!sent.ok) return err('UNAVAILABLE', 'The sign-in code could not be sent.', { status: 503 });
      }
      return ok({ sent: true });
    }
    if (body.action === 'verify_code') {
      const code = String(body.code || '').trim();
      if (!/^\d{6}$/.test(code) || !(await consumeOtp(ctx.app, email, code))) return err('UNAUTHORIZED', 'That code is wrong or has expired.', { status: 401 });
      const context = await identify(ctx, request, email, ip, {});
      await recordLogin(ctx, email, 'otp', ip, context);
      const minutes = Math.min(t.settings.sessionMinutes, 1440);
      writeCookie('vh_launcher', await putChallenge('launcher', { appId: ctx.app.id, email, method: 'otp', context, minutes }), minutes * 60);
      return ok({ done: true });
    }
    return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
  } catch {
    return err('UNAVAILABLE', 'The app launcher is unavailable right now.', { status: 503 });
  }
}
