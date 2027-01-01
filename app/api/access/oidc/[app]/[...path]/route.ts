import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { deploymentSiteOrigin } from '@/lib/platform/publicSite';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { oidcIssuer } from '@/lib/zerotrust/assertion';
import { hashSecret, one, sameSecret } from '@/lib/zerotrust/db';
import { flowKey, type OidcRequest } from '@/lib/zerotrust/flow';
import { contextById, evaluatePerson, loginMethod, putChallenge, takeChallenge, type Ctx, type SessionContext } from '@/lib/zerotrust/runtime';
import { signingKey, signJwt, verifyJwt } from '@/lib/zerotrust/secrets';

export const dynamic = 'force-dynamic';

type Params = { params: { app: string; path: string[] } };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { 'cache-control': 'no-store' };

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });

async function load(params: Params['params']): Promise<Ctx | null> {
  if (!UUID_RE.test(params.app)) return null;
  const ctx = await contextById(params.app);
  return ctx && ctx.app.enabled ? ctx : null;
}

function profile(email: string, method: string, c: SessionContext) {
  return { sub: email, email, email_verified: true, name: c.name || email, groups: c.idpGroups || [], amr: [loginMethod(method)] };
}

async function userinfo(request: Request, ctx: Ctx) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const key = await signingKey(ctx.app.userId);
  const claims = verifyJwt(token, [key.publicJwk]);
  if (!claims || claims.iss !== oidcIssuer(ctx.app.id) || claims.aud !== ctx.app.id || claims.token_use !== 'access') return fail('invalid_token', 401);
  return NextResponse.json({ sub: claims.sub, email: claims.email, email_verified: true, name: claims.name, groups: claims.groups }, { headers: NO_STORE });
}

export async function GET(request: Request, { params }: Params) {
  const path = params.path.join('/');
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-oidc:${ip}`, { limit: 120, windowMs: 60_000 }).ok) return fail('slow_down', 429);
  try {
    const ctx = await load(params);
    if (!ctx) return fail('not_found', 404);
    const issuer = oidcIssuer(ctx.app.id);
    if (path === 'jwks') {
      const key = await signingKey(ctx.app.userId);
      return NextResponse.json({ keys: [key.publicJwk] }, { headers: { 'cache-control': 'public, max-age=300' } });
    }
    if (ctx.app.kind !== 'saas') return fail('not_found', 404);
    if (path === '.well-known/openid-configuration') {
      return NextResponse.json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['openid', 'email', 'profile', 'groups'],
        token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
        code_challenge_methods_supported: ['S256'],
        claims_supported: ['sub', 'email', 'email_verified', 'name', 'groups', 'amr', 'nonce'],
      }, { headers: { 'cache-control': 'public, max-age=300' } });
    }
    if (path === 'userinfo') return await userinfo(request, ctx);
    if (path === 'authorize') {
      const q = new URL(request.url).searchParams;
      const redirectUri = q.get('redirect_uri') || '';
      if (q.get('client_id') !== ctx.app.id || !ctx.app.config.redirectUris.includes(redirectUri)) return fail('invalid_request');
      const clientState = (q.get('state') || '').slice(0, 1000);
      const bounce = (error: string) => {
        const u = new URL(redirectUri);
        u.searchParams.set('error', error);
        if (clientState) u.searchParams.set('state', clientState);
        return NextResponse.redirect(u, 303);
      };
      if (q.get('response_type') !== 'code') return bounce('unsupported_response_type');
      const scope = (q.get('scope') || '').slice(0, 200);
      if (!scope.split(' ').includes('openid')) return bounce('invalid_scope');
      const challenge = q.get('code_challenge') || '';
      if (challenge && (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge))) return bounce('invalid_request');
      const context: OidcRequest = { redirectUri, clientState, nonce: (q.get('nonce') || '').slice(0, 500), challenge, scope, flow: flowKey() };
      const token = await putChallenge('oidc', { appId: ctx.app.id, state: 'request', context, minutes: 15 });
      const login = new URL('/access-login', deploymentSiteOrigin());
      login.searchParams.set('app', ctx.app.id);
      login.searchParams.set('oidc', token);
      return NextResponse.redirect(login, 303);
    }
    return fail('not_found', 404);
  } catch {
    return fail('server_error', 503);
  }
}

export async function POST(request: Request, { params }: Params) {
  const path = params.path.join('/');
  const ip = clientIpFromHeaders(request.headers);
  if (!consumeRateLimit(`zt-oidc-post:${ip}`, { limit: 300, windowMs: 60_000 }).ok) return fail('slow_down', 429);
  try {
    const ctx = await load(params);
    if (!ctx || ctx.app.kind !== 'saas') return fail('not_found', 404);
    if (path === 'userinfo') return await userinfo(request, ctx);
    if (path !== 'token') return fail('not_found', 404);
    const form = new URLSearchParams((await request.text()).slice(0, 10_000));
    let clientId = form.get('client_id') || '';
    let secret = form.get('client_secret') || '';
    const basic = /^Basic\s+(.+)$/i.exec(request.headers.get('authorization') || '');
    if (basic) {
      const decoded = Buffer.from(basic[1], 'base64').toString();
      const i = decoded.indexOf(':');
      clientId = decodeURIComponent(decoded.slice(0, i));
      secret = decodeURIComponent(decoded.slice(i + 1));
    }
    const row = await one<{ client_secret_hash: string | null }>('SELECT client_secret_hash FROM public.zt_apps WHERE id = $1', [ctx.app.id]);
    if (clientId !== ctx.app.id || !secret || !row?.client_secret_hash || !sameSecret(hashSecret(secret), row.client_secret_hash)) return fail('invalid_client', 401);
    if (form.get('grant_type') !== 'authorization_code') return fail('unsupported_grant_type');
    const grant = await takeChallenge<OidcRequest & { identity: SessionContext }>('oidc', form.get('code') || '', ctx.app.id);
    if (!grant || grant.state !== 'grant' || grant.context.redirectUri !== form.get('redirect_uri')) return fail('invalid_grant');
    if (grant.context.challenge) {
      const verifier = form.get('code_verifier') || '';
      if (!sameSecret(crypto.createHash('sha256').update(verifier).digest('base64url'), grant.context.challenge)) return fail('invalid_grant');
    }
    const identity = grant.context.identity;
    const verdict = await evaluatePerson(ctx, { email: grant.email, method: grant.method, ip: identity.ip || ip, context: identity });
    if (!verdict.allowed) return fail('access_denied', 403);
    const key = await signingKey(ctx.app.userId);
    const now = Math.floor(Date.now() / 1000);
    const base = { ...profile(grant.email, grant.method, identity), iss: oidcIssuer(ctx.app.id), aud: ctx.app.id, iat: now, exp: now + 3600 };
    return NextResponse.json({
      access_token: signJwt(key, { ...base, token_use: 'access' }),
      id_token: signJwt(key, { ...base, token_use: 'id', auth_time: now, ...(grant.context.nonce ? { nonce: grant.context.nonce } : {}) }),
      token_type: 'Bearer',
      expires_in: 3600,
      scope: grant.context.scope,
    }, { headers: NO_STORE });
  } catch {
    return fail('server_error', 503);
  }
}
