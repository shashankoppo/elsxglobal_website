/** Sign-in through a customer's OpenID Connect or GitHub identity provider. */

import crypto from 'crypto';
import { deploymentSiteOrigin } from '@/lib/platform/publicSite';
import { one, sameSecret } from './db';
import { cleanTags, isEmail } from './policy';
import { publicJson, unseal, verifyJwt, type Jwk } from './secrets';
import { mapIdp, type ZtIdp } from './store';

export const IDP_CALLBACK = `${deploymentSiteOrigin()}/api/access/idp/callback`;

type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string; userinfo_endpoint?: string };
const discoveries = new Map<string, { at: number; value: Discovery; keys: Jwk[] }>();

export async function discover(issuer: string): Promise<{ value: Discovery; keys: Jwk[] }> {
  const base = issuer.replace(/\/+$/, '');
  const hit = discoveries.get(base);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit;
  const value = await publicJson<Discovery>(`${base}/.well-known/openid-configuration`);
  if (String(value.issuer || '').replace(/\/+$/, '') !== base) throw new Error('Issuer mismatch');
  for (const ep of [value.authorization_endpoint, value.token_endpoint, value.jwks_uri]) {
    if (!/^https:\/\//.test(String(ep || ''))) throw new Error('Invalid endpoint');
  }
  const jwks = await publicJson<{ keys: Jwk[] }>(value.jwks_uri);
  const entry = { at: Date.now(), value, keys: Array.isArray(jwks.keys) ? jwks.keys : [] };
  if (discoveries.size > 500) discoveries.clear();
  discoveries.set(base, entry);
  return entry;
}

export function pkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, nonce: crypto.randomBytes(16).toString('base64url') };
}

export async function authorizeUrl(idp: ZtIdp, state: string, p: { challenge: string; nonce: string }): Promise<string> {
  if (idp.provider === 'github') {
    const u = new URL('https://github.com/login/oauth/authorize');
    u.search = new URLSearchParams({ client_id: idp.clientId, redirect_uri: IDP_CALLBACK, scope: 'read:user user:email read:org', state }).toString();
    return u.toString();
  }
  const { value } = await discover(idp.issuer);
  const u = new URL(value.authorization_endpoint);
  const params: Record<string, string> = {
    client_id: idp.clientId,
    redirect_uri: IDP_CALLBACK,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce: p.nonce,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
  };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

export type IdpIdentity = { email: string; name: string; groups: string[]; mfa: boolean };

export async function completeIdp(owner: string, idpId: string, code: string, p: { verifier: string; nonce: string }): Promise<IdpIdentity> {
  const row = await one('SELECT * FROM public.zt_idps WHERE id = $1 AND user_id = $2 AND enabled', [idpId, owner]);
  const secret = row ? unseal(String(row.secret_cipher)) : null;
  if (!row || !secret) throw new Error('Identity provider unavailable');
  const idp = mapIdp(row);
  const form = (fields: Record<string, string>) => ({
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });

  if (idp.provider === 'github') {
    const token = await publicJson<{ access_token?: string }>('https://github.com/login/oauth/access_token', form({ client_id: idp.clientId, client_secret: secret, code, redirect_uri: IDP_CALLBACK }));
    if (!token.access_token) throw new Error('Token exchange failed');
    const headers = { authorization: `Bearer ${token.access_token}`, accept: 'application/vnd.github+json' };
    const [user, emails, orgs] = await Promise.all([
      publicJson<{ name?: string; login?: string }>('https://api.github.com/user', { headers }),
      publicJson<Array<{ email: string; primary: boolean; verified: boolean }>>('https://api.github.com/user/emails', { headers }),
      publicJson<Array<{ login: string }>>('https://api.github.com/user/orgs?per_page=100', { headers }).catch(() => []),
    ]);
    const email = (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified))?.email.toLowerCase() || '';
    if (!isEmail(email)) throw new Error('No verified email');
    return { email, name: user.name || user.login || '', groups: cleanTags(orgs.map((o) => o.login)), mfa: false };
  }

  let d = await discover(idp.issuer);
  const token = await publicJson<{ id_token?: string; access_token?: string }>(
    d.value.token_endpoint,
    form({ grant_type: 'authorization_code', code, redirect_uri: IDP_CALLBACK, client_id: idp.clientId, client_secret: secret, code_verifier: p.verifier }),
  );
  if (!token.id_token) throw new Error('No identity token');
  let claims = verifyJwt(token.id_token, d.keys);
  if (!claims) {
    discoveries.delete(idp.issuer.replace(/\/+$/, ''));
    d = await discover(idp.issuer);
    claims = verifyJwt(token.id_token, d.keys);
  }
  if (!claims) throw new Error('Identity token signature is invalid');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== d.value.issuer || !aud.includes(idp.clientId)) throw new Error('Identity token audience mismatch');
  if (aud.length > 1 && claims.azp !== idp.clientId) throw new Error('Identity token party mismatch');
  if (!sameSecret(String(claims.nonce || ''), p.nonce)) throw new Error('Nonce mismatch');

  let merged: Record<string, unknown> = claims;
  if ((!claims.email || claims[idp.groupsClaim] === undefined) && token.access_token && d.value.userinfo_endpoint?.startsWith('https://')) {
    const info = await publicJson(d.value.userinfo_endpoint, { headers: { authorization: `Bearer ${token.access_token}` } }).catch(() => null);
    if (info && info.sub === claims.sub) merged = { ...info, ...claims };
  }
  const email = String(merged.email || '').toLowerCase();
  if (!isEmail(email)) throw new Error('No email claim');
  const verified = merged.email_verified === true || merged.email_verified === 'true' || merged.xms_edov === true;
  if (!verified && !idp.trustEmail) throw new Error('Email is not verified');
  const rawGroups = merged[idp.groupsClaim];
  const amr = Array.isArray(claims.amr) ? claims.amr.map(String) : [];
  return {
    email,
    name: String(merged.name || ''),
    groups: cleanTags(Array.isArray(rawGroups) ? rawGroups : rawGroups ? [rawGroups] : []),
    mfa: amr.some((m) => ['mfa', 'otp', 'hwk', 'swk', 'fido', 'sms'].includes(m)),
  };
}
