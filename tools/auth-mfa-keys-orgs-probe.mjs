#!/usr/bin/env node
/**
 * Local auth, MFA, API-key, org, Access, and ZT-adjacent desk probes.
 * Refuses production hosts.
 * Usage: node tools/auth-mfa-keys-orgs-probe.mjs [http://127.0.0.1:3000]
 */
const BASE = (process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const parsed = new URL(BASE);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) {
  console.error('Refusing non-local harness URL.');
  process.exit(2);
}

async function get(path) {
  try {
    const res = await fetch(`${BASE}${path}`, { redirect: 'manual' });
    const text = await res.text();
    return { status: res.status, location: res.headers.get('location') || '', text };
  } catch (error) {
    return { status: 0, location: '', text: error instanceof Error ? error.message : 'fetch failed' };
  }
}

function unsigned(row) {
  return row.status === 401 || row.status === 403;
}

function gatedPage(row) {
  return [200, 302, 303, 307, 308, 401].includes(row.status);
}

const results = [];

const health = await get('/api/health');
results.push({ name: 'local health', ok: health.status === 200, detail: `HTTP ${health.status}` });

const login = await get('/portal/login');
results.push({
  name: 'login page',
  ok: login.status === 200 && /authenticator|Sign In|Two-factor/i.test(login.text),
  detail: `HTTP ${login.status}`,
});

for (const path of [
  '/api/portal/api-keys',
  '/api/portal/organizations',
  '/api/portal/profile',
  '/api/iam/whoami',
  '/api/portal/zero-trust',
  '/api/portal/network-desk?kind=dex',
  '/api/portal/zt-network-desk?kind=casb',
  '/api/portal/zt-network-desk?kind=dlp',
  '/api/portal/zt-network-desk?kind=browser-isolation',
]) {
  const row = await get(path);
  results.push({ name: `${path} unauthenticated`, ok: unsigned(row), detail: `HTTP ${row.status}` });
}

for (const path of [
  '/portal/profile',
  '/portal/profile/settings',
  '/portal/organization',
  '/portal/account/api-tokens',
  '/portal/access',
  '/portal/app-access',
  '/portal/app-access/policies',
  '/portal/zero-trust',
  '/portal/desk/dex',
  '/portal/desk/dex/tests',
  '/portal/desk/dex/results',
  '/portal/desk/casb',
  '/portal/desk/casb/scans',
  '/portal/desk/casb/findings',
  '/portal/desk/dlp',
  '/portal/desk/dlp/profiles',
  '/portal/desk/dlp/matches',
  '/portal/desk/dlp/settings',
  '/portal/desk/browser-isolation',
  '/portal/desk/browser-isolation/policies',
  '/portal/desk/browser-isolation/sessions',
]) {
  const row = await get(path);
  results.push({
    name: `${path} gated`,
    ok: gatedPage(row),
    detail: `HTTP ${row.status}${row.location ? ` -> ${row.location}` : ''}`,
  });
}

let failed = 0;
for (const row of results) {
  console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name}  ${row.detail}`);
  if (!row.ok) failed += 1;
}
process.exit(failed ? 1 : 0);
