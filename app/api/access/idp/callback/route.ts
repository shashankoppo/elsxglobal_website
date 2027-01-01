import { NextResponse } from 'next/server';
import { deploymentSiteOrigin } from '@/lib/platform/publicSite';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { logEvent } from '@/lib/zerotrust/db';
import { holdPending, identify, readCookie, type FlowTarget } from '@/lib/zerotrust/flow';
import { completeIdp } from '@/lib/zerotrust/idp';
import { contextById, takeChallenge } from '@/lib/zerotrust/runtime';

export const dynamic = 'force-dynamic';

type IdpState = { idp: string; verifier: string; nonce: string; target: FlowTarget; flow: string };

function back(params: Record<string, string>) {
  const url = new URL('/access-login', deploymentSiteOrigin());
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return NextResponse.redirect(url, 303);
}

export async function GET(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-idp:${ip}`, { limit: 30, windowMs: 60_000 }).ok) return back({ error: 'busy' });
  const q = new URL(request.url).searchParams;
  try {
    const row = await takeChallenge<IdpState>('idp', q.get('state') || '');
    if (!row || !row.context.flow || row.context.flow !== readCookie('vh_flow')) return back({ error: 'expired' });
    const s = row.context;
    const params = { app: row.app_id, state: s.target.state, oidc: s.target.oidc, launcher: s.target.launcher ? '1' : '' };
    const ctx = await contextById(row.app_id);
    if (!ctx || !ctx.app.enabled || !ctx.idps.some((i) => i.id === s.idp)) return back({ ...params, error: 'idp' });
    const code = q.get('code') || '';
    if (!code) return back({ ...params, error: 'cancelled' });
    try {
      const who = await completeIdp(ctx.app.userId, s.idp, code.slice(0, 4000), s);
      const context = await identify(ctx, request, who.email, ip, { mfa: who.mfa, idpGroups: who.groups, idp: s.idp, name: who.name });
      const ticket = await holdPending(ctx, who.email, 'sso', { context, target: s.target, mode: 'resume' });
      return back({ ...params, ticket });
    } catch (e) {
      await logEvent({ userId: ctx.app.userId, appId: ctx.app.id, kind: 'login', outcome: 'denied', ip, detail: `Identity provider sign-in failed: ${e instanceof Error ? e.message : 'error'}` });
      return back({ ...params, error: 'idp' });
    }
  } catch {
    return back({ error: 'expired' });
  }
}
