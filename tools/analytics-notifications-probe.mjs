#!/usr/bin/env node
/**
 * Local-only analytics and notifications probe.
 * Never targets production hosts. Unauthenticated reads must fail closed.
 */

const DEFAULT_BASE = 'http://127.0.0.1:3000';

function parseArgs(argv) {
  const out = { base: process.env.PROBE_BASE_URL || DEFAULT_BASE };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--base' && argv[i + 1]) {
      out.base = argv[i + 1];
      i += 1;
    }
  }
  return out;
}

function assertLocal(base) {
  const url = new URL(base);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) {
    throw new Error(`refusing non-local probe host: ${url.hostname}`);
  }
}

async function hit(base, path, init = {}) {
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(`${base}${path}`, { redirect: 'manual', cache: 'no-store', ...init });
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (res.status >= 500 && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      return { status: res.status, location: res.headers.get('location'), json, text };
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError || new Error(`request failed: ${path}`);
}

function fail(message) {
  console.error(`FAIL ${message}`);
  process.exitCode = 1;
}

function pass(message) {
  console.log(`PASS ${message}`);
}

async function main() {
  const { base } = parseArgs(process.argv);
  assertLocal(base);

  const pages = [
    '/portal/analytics',
    '/portal/analytics/query',
    '/portal/usage',
    '/portal/usage/records',
    '/portal/notifications',
    '/portal/notifications/preferences',
    '/portal/notifications/alerts',
    '/portal/notifications/channels',
    '/portal/notifications/query',
    '/portal/analytics/query',
    '/portal/usage/rates',
  ];

  for (const path of pages) {
    const res = await hit(base, path);
    if (res.status === 307 || res.status === 302 || res.status === 303) {
      const loc = res.location || '';
      if (loc.includes('/portal/login')) pass(`${path} redirects unsigned visitors to login`);
      else fail(`${path} redirected to ${loc || 'unknown'}`);
    } else if (res.status === 200) {
      pass(`${path} rendered ${res.status} (session may already be present)`);
    } else {
      fail(`${path} returned ${res.status}`);
    }
  }

  const guarded = [
    '/api/portal/notifications',
    '/api/portal/notification-preferences',
    '/api/portal/alerts',
    '/api/portal/usage/explorer?days=30',
    '/api/v1/analytics/sites',
  ];
  for (const path of guarded) {
    const res = await hit(base, path);
    if (res.status === 401) pass(`${path} returns 401 without a session`);
    else fail(`${path} expected 401, got ${res.status}`);
  }

  const push = await hit(base, '/api/portal/push');
  if (push.status !== 200 || !push.json) {
    fail(`/api/portal/push returned ${push.status}`);
  } else {
    const payload = push.json.data || push.json;
    if (typeof payload.configured !== 'boolean' || typeof payload.smsConfigured !== 'boolean') {
      fail('/api/portal/push missing configured/smsConfigured booleans');
    } else if (payload.configured === false && payload.publicKey) {
      fail('/api/portal/push exposed a public key while push is unconfigured');
    } else {
      pass(
        `/api/portal/push configured=${payload.configured} smsConfigured=${payload.smsConfigured} publicKey=${payload.publicKey ? 'present' : 'absent'}`
      );
    }
  }

  const cookie = process.env.PROBE_COOKIE || '';
  if (!cookie) {
    console.log('SKIP authenticated inbox/analytics/preference probes (set PROBE_COOKIE for a local session)');
    return;
  }

  const authed = { headers: { cookie } };
  const inbox = await hit(base, '/api/portal/notifications', authed);
  if (inbox.status === 200 && Array.isArray((inbox.json?.data || inbox.json)?.notifications)) {
    const rows = (inbox.json.data || inbox.json).notifications;
    pass(`inbox read stored ${rows.length} notification row(s)`);
  } else {
    fail(`authenticated inbox read failed: ${inbox.status}`);
  }

  const prefs = await hit(base, '/api/portal/notification-preferences', authed);
  if (prefs.status !== 200) {
    fail(`authenticated preferences read failed: ${prefs.status}`);
  } else {
    const payload = prefs.json?.data || prefs.json;
    pass(
      `preferences read email=${payload.email_enabled} pushConfigured=${payload.channels?.pushConfigured} smsConfigured=${payload.channels?.smsConfigured}`
    );
    const save = await hit(base, '/api/portal/notification-preferences', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        email_enabled: payload.email_enabled !== false,
        offers_enabled: payload.offers_enabled !== false,
        renewal_reminders_enabled: payload.renewal_reminders_enabled !== false,
        sms_enabled: Boolean(payload.sms_enabled),
        push_enabled: Boolean(payload.push_enabled),
      }),
    });
    if (save.status === 200) pass('preference save round-trip succeeded');
    else fail(`preference save failed: ${save.status}`);
  }

  const sites = await hit(base, '/api/v1/analytics/sites', authed);
  if (sites.status === 200) {
    const rows = (sites.json?.data || sites.json)?.sites || [];
    pass(`analytics sites read stored ${Array.isArray(rows) ? rows.length : 0} site(s)`);
  } else if (sites.status === 402 || sites.status === 403) {
    pass(`analytics sites returned ${sites.status} (entitlement or license not on this account)`);
  } else {
    fail(`analytics sites read failed: ${sites.status}`);
  }

  const usage = await hit(base, '/api/portal/usage/explorer?days=30', authed);
  if (usage.status === 200) {
    const payload = usage.json?.data || usage.json;
    pass(`usage explorer read stored record_count=${payload.record_count}`);
  } else {
    fail(`usage explorer read failed: ${usage.status}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
