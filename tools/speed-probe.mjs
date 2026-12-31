#!/usr/bin/env node
/**
 * Local Speed harness probe. Refuses non-local hosts. Never talks to production.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const HARNESS_JWT = 'harness-test-jwt-secret-wave0-must-be-32chars-min';

function makeJwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.SPEED_PROBE_BASE || 'http://127.0.0.1:3010').replace(/\/+$/, '');
const AUTH = (process.env.SPEED_PROBE_GOTRUE || 'http://127.0.0.1:54321').replace(/\/+$/, '');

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

function cookieHeader(session) {
  const payload = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  return `elsxglobal-auth-token=base64-${payload}`;
}

async function req(url, init = {}) {
  let res;
  try {
    res = await fetch(url, { redirect: 'manual', ...init });
  } catch (error) {
    const cause = error instanceof Error ? error.cause || error.message : error;
    throw new Error(`fetch failed ${url}: ${cause}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, text, json, status: res.status, headers: res.headers, bytes: buf.length };
}

function sql(query) {
  const result = spawnSync(
    'docker',
    ['exec', 'supabase-db', 'psql', '-U', 'postgres', '-t', '-A', '-c', query],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || 'local psql failed');
  }
  return String(result.stdout || '').trim();
}

function headerDump(headers) {
  return {
    statusNote: headers.get('content-type'),
    minify: headers.get('x-vault-minify'),
    compression: headers.get('x-vault-compression'),
    encoding: headers.get('content-encoding'),
    vary: headers.get('vary'),
  };
}

async function main() {
  assertLocal(BASE, 'SPEED_PROBE_BASE');
  assertLocal(AUTH, 'SPEED_PROBE_GOTRUE');
  const env = { ...readEnvFile('.env'), ...process.env };
  const now = Math.floor(Date.now() / 1000);
  const harnessAnon = makeJwt({ role: 'anon', iss: 'supabase', iat: now, exp: now + 3600 }, HARNESS_JWT);
  const service = makeJwt({ role: 'service_role', iss: 'supabase', iat: now, exp: now + 3600 }, HARNESS_JWT);
  const anon = env.SPEED_PROBE_ANON_KEY || harnessAnon;

  const unsigned = await req(`${BASE}/api/portal/speed`);
  console.log(`unsigned-speed ${unsigned.status}`);

  const email = `speed-probe-${Date.now()}@example.com`;
  const password = `Probe-${Date.now()}-Aa1`;
  const createdUser = await req(`${AUTH}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: service, Authorization: `Bearer ${service}` },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (createdUser.status !== 200 && createdUser.status !== 201) {
    throw new Error(`local admin user create failed status ${createdUser.status}`);
  }
  const token = await req(`${AUTH}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
    body: JSON.stringify({ email, password }),
  });
  if (token.status !== 200 || !token.json?.access_token) {
    throw new Error(`local login failed status ${token.status}`);
  }
  const session = token.json;
  const userId = session.user?.id;
  if (!userId) throw new Error('local login returned no user id');
  const cookie = cookieHeader({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type || 'bearer',
    user: session.user,
  });
  const authed = { headers: { Cookie: cookie, 'Content-Type': 'application/json' } };

  const created = await req(`${BASE}/api/portal/catalog`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({
      kind: 'speed',
      name: `speed-probe-${Date.now().toString().slice(-6)}`,
      metadata: { hostname: '', minify: 'on', compression: 'on' },
    }),
  });
  const recordId = created.json?.data?.resource?.id || created.json?.resource?.id || '';
  console.log(`create-speed ${created.status} id=${recordId ? 'yes' : 'no'}`);

  const stamp = Date.now().toString().slice(-8);
  const project = `speedp${stamp}`;
  const policy = `speedc${stamp}`;
  sql(
    `INSERT INTO public.cloud_pages_projects (user_id, name, git_repo, status) VALUES ('${userId}', '${project}', 'https://example.com/speed-probe.git', 'idle')`,
  );
  sql(
    `INSERT INTO public.edge_cdn_policies (user_id, name, domain, origin_url, cache_ttl_seconds, status) VALUES ('${userId}', '${policy}', 'speed.example.com', 'https://example.com', 60, 'active')`,
  );
  console.log(`pages-project ${project}`);
  console.log(`cdn-policy ${policy}`);

  const pagesOn = await req(`${BASE}/p/${project}/`, {
    headers: { Accept: 'text/html', 'Accept-Encoding': 'gzip' },
  });
  console.log(`p-enabled status=${pagesOn.status} ${JSON.stringify(headerDump(pagesOn.headers))} bytes=${pagesOn.bytes}`);

  const cdnOn = await req(`${BASE}/c/${policy}/`, {
    headers: { Accept: 'text/html', 'Accept-Encoding': 'gzip' },
  });
  console.log(`c-enabled status=${cdnOn.status} ${JSON.stringify(headerDump(cdnOn.headers))} bytes=${cdnOn.bytes}`);

  const listed = await req(`${BASE}/api/portal/speed`, { headers: { Cookie: cookie } });
  console.log(
    `speed-get ${listed.status} resources=${listed.json?.data?.resources?.length ?? 'n/a'} policies=${listed.json?.data?.policies?.length ?? 'n/a'} projects=${listed.json?.data?.projects?.length ?? 'n/a'}`,
  );

  const probedPages = await req(`${BASE}/api/portal/speed`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({ path: `/p/${project}/`, id: recordId }),
  });
  console.log(`speed-post-p ${probedPages.status} ${JSON.stringify(probedPages.json?.data?.probe || probedPages.json?.probe || null)}`);

  const probedCdn = await req(`${BASE}/api/portal/speed`, {
    method: 'POST',
    ...authed,
    body: JSON.stringify({ path: `/c/${policy}/`, id: recordId }),
  });
  console.log(`speed-post-c ${probedCdn.status} ${JSON.stringify(probedCdn.json?.data?.probe || probedCdn.json?.probe || null)}`);

  if (recordId) {
    const disabled = await req(`${BASE}/api/portal/catalog`, {
      method: 'POST',
      ...authed,
      body: JSON.stringify({ kind: 'speed', id: recordId, action: 'disable' }),
    });
    console.log(`disable-speed ${disabled.status}`);
    const pagesOff = await req(`${BASE}/p/${project}/`, {
      headers: { Accept: 'text/html', 'Accept-Encoding': 'gzip' },
    });
    console.log(`p-disabled status=${pagesOff.status} ${JSON.stringify(headerDump(pagesOff.headers))} bytes=${pagesOff.bytes}`);
    const cdnOff = await req(`${BASE}/c/${policy}/`, {
      headers: { Accept: 'text/html', 'Accept-Encoding': 'gzip' },
    });
    console.log(`c-disabled status=${cdnOff.status} ${JSON.stringify(headerDump(cdnOff.headers))} bytes=${cdnOff.bytes}`);
  }

  sql(`DELETE FROM public.cloud_pages_projects WHERE user_id = '${userId}' AND name = '${project}'`);
  sql(`DELETE FROM public.edge_cdn_policies WHERE user_id = '${userId}' AND name = '${policy}'`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
