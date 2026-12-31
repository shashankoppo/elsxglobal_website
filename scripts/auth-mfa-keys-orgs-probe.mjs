#!/usr/bin/env node
/**
 * Local harness probes for portal login, MFA step, API keys, and org members.
 * Refuses non-local hosts. Never talks to production.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.AUTH_PROBE_BASE || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const AUTH = (process.env.AUTH_PROBE_GOTRUE || 'http://127.0.0.1:54321').replace(/\/+$/, '');
const HARNESS_JWT = 'harness-test-jwt-secret-wave0-must-be-32chars-min';

function assertLocal(url, label) {
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error(`${label} must be local, got ${host}`);
  }
}

function readEnvFile(name) {
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

function makeJwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function cookieCandidates(session) {
  const json = JSON.stringify(session);
  const payload = Buffer.from(json, 'utf8').toString('base64url');
  return [
    `elsxglobal-auth-token=base64-${payload}`,
    `elsxglobal-auth-token=${encodeURIComponent(json)}`,
  ];
}

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(secret || '')
    .replace(/=+$/g, '')
    .toUpperCase();
  let bits = '';
  for (const char of clean) {
    const value = alphabet.indexOf(char);
    if (value < 0) continue;
    bits += value.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const key = Buffer.from(bytes);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

async function req(url, init = {}) {
  const res = await fetch(url, { redirect: 'manual', ...init });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, text, json, status: res.status, location: res.headers.get('location') || '' };
}

function pass(name, detail) {
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail) {
  console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
}

async function resolveServiceKey(env) {
  const now = Math.floor(Date.now() / 1000);
  const minted = makeJwt({ role: 'service_role', iss: 'supabase', iat: now, exp: now + 3600 }, HARNESS_JWT);
  const candidates = [env.SUPABASE_SERVICE_ROLE_KEY, env.SERVICE_ROLE_KEY, minted].filter(Boolean);
  for (const key of candidates) {
    const hit = await req(`${AUTH}/auth/v1/admin/users?page=1&per_page=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (hit.status === 200) return key;
  }
  return '';
}

async function main() {
  assertLocal(BASE, 'AUTH_PROBE_BASE');
  assertLocal(AUTH, 'AUTH_PROBE_GOTRUE');
  const env = { ...readEnvFile('.env'), ...process.env };
  const now = Math.floor(Date.now() / 1000);
  const harnessAnon = makeJwt({ role: 'anon', iss: 'supabase', iat: now, exp: now + 3600 }, HARNESS_JWT);
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.ANON_KEY || harnessAnon;
  if (!anon) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is required for local probes');

  const results = [];
  const record = (ok, name, detail) => {
    results.push({ ok, name, detail });
    (ok ? pass : fail)(name, detail);
  };

  const loginPage = await req(`${BASE}/portal/login`);
  record(loginPage.status === 200 && /Sign In|Welcome back/i.test(loginPage.text), 'login page', `status ${loginPage.status}`);

  const mfaPage = await req(`${BASE}/portal/login?mfa=1`);
  record(mfaPage.status === 200, 'login MFA resume page', `status ${mfaPage.status}`);

  const signupPage = await req(`${BASE}/portal/signup`);
  record(signupPage.status === 200 && /Create/i.test(signupPage.text), 'signup page', `status ${signupPage.status}`);

  for (const [name, url] of [
    ['api-keys 401', `${BASE}/api/portal/api-keys`],
    ['organizations 401', `${BASE}/api/portal/organizations`],
    ['whoami 401', `${BASE}/api/iam/whoami`],
    ['profile 401', `${BASE}/api/portal/profile`],
  ]) {
    const hit = await req(url);
    record(hit.status === 401, name, `status ${hit.status}`);
  }

  const keysDesk = await req(`${BASE}/portal/account/api-tokens`);
  record(
    keysDesk.status === 307 || keysDesk.status === 302 || keysDesk.status === 303 || /\/portal\/login/.test(keysDesk.location),
    'api-tokens desk redirects unsigned',
    `status ${keysDesk.status} location ${keysDesk.location}`,
  );

  const orgDesk = await req(`${BASE}/portal/organization`);
  record(
    orgDesk.status === 307 || orgDesk.status === 302 || orgDesk.status === 303 || /\/portal\/login/.test(orgDesk.location),
    'organization desk redirects unsigned',
    `status ${orgDesk.status} location ${orgDesk.location}`,
  );

  const email = `auth-probe-${Date.now()}@example.com`;
  const password = `Probe-${Date.now()}-Aa1`;
  const signup = await req(`${AUTH}/auth/v1/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
    body: JSON.stringify({ email, password }),
  });
  const signedUp = signup.status === 200 && Boolean(signup.json?.access_token || signup.json?.user);
  record(
    signedUp,
    'local signup',
    signedUp
      ? `status ${signup.status}`
      : `status ${signup.status} ${signup.json?.msg || signup.json?.error_code || 'mailer refused confirmation send'}`,
  );

  let token = await req(`${AUTH}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
    body: JSON.stringify({ email, password }),
  });
  let session = token.json;
  let loggedIn = token.status === 200 && Boolean(session?.access_token);
  let loginEmail = email;

  if (!loggedIn) {
    const service = await resolveServiceKey(env);
    record(Boolean(service), 'local admin key for confirmed probe user', service ? 'service role accepted' : 'no local service role');
    if (service) {
      loginEmail = `auth-probe-admin-${Date.now()}@example.com`;
      const createdUser = await req(`${AUTH}/auth/v1/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: service, Authorization: `Bearer ${service}` },
        body: JSON.stringify({ email: loginEmail, password, email_confirm: true }),
      });
      record(
        createdUser.status === 200 || createdUser.status === 201,
        'confirmed probe user',
        `status ${createdUser.status}`,
      );
      token = await req(`${AUTH}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
        body: JSON.stringify({ email: loginEmail, password }),
      });
      session = token.json;
      loggedIn = token.status === 200 && Boolean(session?.access_token);
    }
  }

  record(loggedIn, 'password login grant', `status ${token.status}`);

  if (!loggedIn) {
    const failed = results.filter((row) => !row.ok).length;
    console.log(`SUMMARY ${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  }

  let cookie = '';
  let whoami = { status: 0, json: null };
  for (const candidate of cookieCandidates({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type || 'bearer',
    user: session.user,
  })) {
    const hit = await req(`${BASE}/api/iam/whoami`, { headers: { Cookie: candidate, 'Content-Type': 'application/json' } });
    if (hit.status === 200) {
      cookie = candidate;
      whoami = hit;
      break;
    }
    whoami = hit;
  }
  const authed = { headers: { Cookie: cookie, 'Content-Type': 'application/json' } };

  record(whoami.status === 200 && whoami.json?.email === loginEmail, 'whoami session', `status ${whoami.status}`);
  record(whoami.json?.staffRole == null || whoami.json?.staffRole === 'none' || whoami.json?.staffRole === '', 'org signup is not staff', `staffRole ${whoami.json?.staffRole}`);

  const keysEmpty = await req(`${BASE}/api/portal/api-keys`, authed);
  const emptyKeys = Array.isArray(keysEmpty.json?.data?.keys) ? keysEmpty.json.data.keys : null;
  record(keysEmpty.status === 200 && Array.isArray(emptyKeys), 'key list', `status ${keysEmpty.status} count ${emptyKeys ? emptyKeys.length : 'n/a'}`);

  const created = await req(`${BASE}/api/portal/api-keys`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({ name: 'probe-key', scopes: ['read'] }),
  });
  const secret = created.json?.data?.secret;
  const keyId = created.json?.data?.key?.id;
  record(
    created.status === 200 && typeof secret === 'string' && secret.startsWith('vh_live_'),
    'key create',
    `status ${created.status}${created.json?.error ? ` ${created.json.error}` : ''}`,
  );

  const listed = await req(`${BASE}/api/portal/api-keys`, authed);
  const listedBlob = JSON.stringify(listed.json || {});
  record(
    listed.status === 200 && !listedBlob.includes(String(secret || 'missing-secret')) && listedBlob.includes(String(keyId || 'missing-id')),
    'key list omits secret',
    `status ${listed.status}`,
  );

  if (keyId) {
    const rotated = await req(`${BASE}/api/portal/api-keys`, {
      method: 'PATCH',
      ...authed,
      body: JSON.stringify({ id: keyId, action: 'rotate' }),
    });
    record(rotated.status === 200 && typeof rotated.json?.data?.secret === 'string', 'key rotate', `status ${rotated.status}`);

    const revoked = await req(`${BASE}/api/portal/api-keys?id=${encodeURIComponent(keyId)}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    record(revoked.status === 200, 'key revoke', `status ${revoked.status}`);
  }

  const orgsEmpty = await req(`${BASE}/api/portal/organizations`, authed);
  record(orgsEmpty.status === 200, 'member org list', `status ${orgsEmpty.status}`);

  const createdOrg = await req(`${BASE}/api/portal/organizations`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({ action: 'create', name: `Probe Org ${Date.now()}` }),
  });
  const orgId = createdOrg.json?.data?.organization?.id;
  record(createdOrg.status === 200 && Boolean(orgId), 'org create', `status ${createdOrg.status}`);

  if (orgId) {
    const members = await req(`${BASE}/api/portal/organizations`, {
      method: 'POST',
      ...authed,
      body: JSON.stringify({ action: 'list_members', org_id: orgId }),
    });
    const roster = members.json?.data?.members;
    record(members.status === 200 && Array.isArray(roster) && roster.length >= 1, 'member list', `status ${members.status} count ${Array.isArray(roster) ? roster.length : 'n/a'}`);

    const viewerInvite = await req(`${BASE}/api/portal/organizations`, {
      method: 'POST',
      ...authed,
      body: JSON.stringify({ action: 'invite', org_id: orgId, email: `invitee-${Date.now()}@example.com`, role: 'viewer' }),
    });
    record(viewerInvite.status === 200, 'member invite', `status ${viewerInvite.status}`);
  }

  const adminApi = await req(`${BASE}/api/admin`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({ action: 'list-users' }),
  });
  record(adminApi.status === 401 || adminApi.status === 403, 'customer admin 403/401', `status ${adminApi.status}`);

  const factors = await req(`${AUTH}/auth/v1/user`, {
    headers: { apikey: anon, Authorization: `Bearer ${session.access_token}` },
  });
  const factorList = Array.isArray(factors.json?.factors) ? factors.json.factors : [];
  record(factors.status === 200, 'MFA factors probe', `status ${factors.status} count ${factorList.length}`);

  const enroll = await req(`${AUTH}/auth/v1/factors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ factor_type: 'totp', friendly_name: 'probe' }),
  });
  const factorId = enroll.json?.id;
  const totpSecret = enroll.json?.totp?.secret;
  record(
    enroll.status === 200 || enroll.status === 422 || enroll.status === 400,
    'MFA enroll attempt',
    `status ${enroll.status}${factorId ? ' factor issued' : ''}`,
  );

  if (factorId && totpSecret) {
    const challenge = await req(`${AUTH}/auth/v1/factors/${factorId}/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({}),
    });
    const challengeId = challenge.json?.id;
    const verify = challengeId
      ? await req(`${AUTH}/auth/v1/factors/${factorId}/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ challenge_id: challengeId, code: totp(totpSecret) }),
        })
      : { status: 0, json: null };
    record(verify.status === 200 && Boolean(verify.json?.access_token), 'MFA TOTP verify', `status ${verify.status}`);
  } else {
    record(false, 'MFA TOTP verify', 'enroll did not return a TOTP secret');
  }

  const failed = results.filter((row) => !row.ok).length;
  console.log(`SUMMARY ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
