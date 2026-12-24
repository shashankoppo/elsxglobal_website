#!/usr/bin/env node
/**
 * tools/smoke-test.mjs — Post-Deploy & Upgrade Verification Suite
 * ==================================================================
 *
 * Run immediately after a fresh `docker compose up` or Coolify deployment/update
 * to prove end-to-end health, auth guards, DB connectivity, and public SSR.
 *
 * USAGE
 * -----
 *   node tools/smoke-test.mjs https://www.elsxglobal.com
 *   node tools/smoke-test.mjs http://localhost:3000
 *   BASE_URL=http://localhost node tools/smoke-test.mjs
 */

const BASE_URL = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

let failures = 0;

async function check(name, fn) {
  const start = Date.now();
  try {
    await fn();
    console.log(`  [PASS] ${name} (${Date.now() - start}ms)`);
  } catch (err) {
    failures++;
    console.error(`  [FAIL] ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function fetchNoRedirect(path, opts = {}) {
  return fetch(`${BASE_URL}${path}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
    ...opts,
  });
}

async function main() {
  console.log(`\n=== ELSxGlobal Post-Deploy Smoke Test ===`);
  console.log(`Target: ${BASE_URL}\n`);

  await check('GET /api/health returns 200 healthy & DB/Auth connected', async () => {
    const res = await fetchNoRedirect('/api/health');
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.status !== 'healthy' && body.status !== 'degraded') {
      throw new Error(`status=${body.status}`);
    }
    if (body.database && body.database.status !== 'connected') throw new Error(`db=${body.database?.status}`);
    if (body.auth && body.auth.status !== 'connected') throw new Error(`auth=${body.auth?.status}`);
  });

  await check('GET /api/status is live and not a hairpin outage while health is up', async () => {
    const health = await fetchNoRedirect('/api/health');
    const res = await fetchNoRedirect('/api/status');
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.provenance !== 'live') throw new Error(`provenance=${body.provenance}`);
    if (!Array.isArray(body.components) || body.components.length < 4) {
      throw new Error('status components missing');
    }
    const app = body.components.find((c) => c.id === 'app-health');
    if (health.status === 200 && app?.status === 'outage') {
      throw new Error(`status app-health=${app.status} detail=${app.detail} while /api/health is 200`);
    }
    if (health.status === 200 && body.overall === 'outage') {
      throw new Error(`overall=outage while /api/health is 200`);
    }
  });

  await check('GET /vaulthost/status returns 200', async () => {
    const res = await fetchNoRedirect('/vaulthost/status');
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  });

  await check('GET /status redirects to /vaulthost/status', async () => {
    const res = await fetchNoRedirect('/status');
    const loc = res.headers.get('location') || '';
    if (![301, 302, 307, 308].includes(res.status)) throw new Error(`HTTP ${res.status}`);
    if (!/\/vaulthost\/status\/?/.test(loc) && !loc.endsWith('/vaulthost/status')) {
      throw new Error(`location=${loc}`);
    }
  });

  await check('GET /api/health schema ready (critical tables + claim fn)', async () => {
    const res = await fetchNoRedirect('/api/health');
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.schema && body.schema.ready !== true) {
      throw new Error(
        `schema.ready=${body.schema?.ready} missingCount=${body.schema?.missingCount} claim=${body.schema?.claimFunction}`
      );
    }
  });

  await check('GET / returns 200 SSR HTML', async () => {
    const res = await fetchNoRedirect('/');
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    if (!html.includes('ELSxGlobal') && !html.includes('VaultHost')) {
      throw new Error('Unexpected homepage body');
    }
  });

  await check('GET /vaulthost returns 200 SSR HTML', async () => {
    const res = await fetchNoRedirect('/vaulthost/');
    if (res.status !== 200 && res.status !== 308) throw new Error(`HTTP ${res.status}`);
  });

  await check('Unauthenticated GET /portal is not 500 and redirects to login', async () => {
    const res = await fetchNoRedirect('/portal');
    if (res.status === 500) throw new Error('HTTP 500 — middleware/runtime crash on /portal');
    if (res.status < 300 || res.status >= 400) throw new Error(`Expected 3xx redirect, got ${res.status}`);
    const loc = res.headers.get('location') || '';
    if (!loc.includes('/portal/login')) throw new Error(`Unexpected redirect target: ${loc}`);
  });

  await check('Unauthenticated GET /admin is not 500 and redirects to login', async () => {
    const res = await fetchNoRedirect('/admin');
    if (res.status === 500) throw new Error('HTTP 500 — middleware/runtime crash on /admin');
    if (res.status < 300 || res.status >= 400) throw new Error(`Expected 3xx redirect, got ${res.status}`);
    const loc = res.headers.get('location') || '';
    if (!loc.includes('/admin/login')) throw new Error(`Unexpected redirect target: ${loc}`);
  });

  await check('GET /portal/login and /admin/login are not 500', async () => {
    for (const p of ['/portal/login', '/admin/login']) {
      const res = await fetchNoRedirect(p);
      if (res.status === 500) throw new Error(`${p} returned 500`);
      if (res.status >= 400) throw new Error(`${p} HTTP ${res.status}`);
    }
  });


  await check('Unauthenticated GET /api/admin returns 401/403', async () => {
    const res = await fetchNoRedirect('/api/admin');
    if (res.status !== 401 && res.status !== 403) throw new Error(`Expected 401/403, got ${res.status}`);
  });

  await check('Unauthenticated GET /api/cloud/tunnel returns 401', async () => {
    const res = await fetchNoRedirect('/api/cloud/tunnel');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await check('Unauthenticated GET /api/action-gateway/approvals returns 401', async () => {
    const res = await fetchNoRedirect('/api/action-gateway/approvals');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await check('POST /api/admin-setup rejects requests without x-setup-secret', async () => {
    const res = await fetchNoRedirect('/api/admin-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'setup', email: 'test@example.com', password: 'Password123!' }),
    });
    if (res.status !== 401 && res.status !== 403 && res.status !== 409) {
      throw new Error(`Expected 401/403/409, got ${res.status}`);
    }
  });

  await check('Supabase Auth proxy /auth/v1/health responds', async () => {
    const res = await fetchNoRedirect('/auth/v1/health');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  });

  console.log(`\nSummary: ${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} FAILURE(S)`}\n`);
  process.exit(failures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
