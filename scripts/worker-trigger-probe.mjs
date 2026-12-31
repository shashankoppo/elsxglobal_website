#!/usr/bin/env node
/**
 * Local worker-trigger probe. Never talks to production.
 * Verifies cron collect, CRON logs, last_fired_at, disable skip, and HTTP gate.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

loadEnv();

const BASE = (process.env.WORKER_TRIGGER_PROBE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3000').replace(
  /\/+$/,
  '',
);
const AUTH = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/+$/, '');
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN = process.env.ADMIN_SECRET || '';
const DATABASE_URL = process.env.DATABASE_URL || '';

function refuse(reason) {
  console.error(`[worker-trigger-probe] ${reason}`);
  process.exit(1);
}

function assertLocal(url, label) {
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    refuse(`${label} is not local: ${host}`);
  }
}

assertLocal(BASE, 'probe URL');
assertLocal(AUTH, 'auth URL');
if (DATABASE_URL) {
  const dbHost = new URL(DATABASE_URL.replace(/^postgresql:/, 'http:')).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(dbHost)) refuse(`DATABASE_URL is not local: ${dbHost}`);
}

if (!ANON || !SERVICE || !ADMIN || !DATABASE_URL) {
  refuse('Missing local ANON, SERVICE_ROLE, ADMIN_SECRET, or DATABASE_URL');
}

const suffix = crypto.randomBytes(4).toString('hex');
const email = `trigger-probe-${suffix}@example.test`;
const password = `Probe-${suffix}-Aa1!`;
const workerName = `trgw${suffix}`.slice(0, 20);

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 240) };
  }
  return { res, json, text };
}

function dataOf(payload) {
  if (!payload || typeof payload !== 'object') return {};
  if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) return payload.data;
  return payload;
}

async function main() {
  const pg = require('pg');
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();

  const created = await jsonFetch(`${AUTH}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE,
      Authorization: `Bearer ${SERVICE}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    }),
  });
  if (!created.res.ok) refuse(`Could not create probe user: ${created.res.status} ${created.text.slice(0, 200)}`);
  const userId = created.json?.id || created.json?.user?.id;
  if (!userId) refuse('Probe user id missing');

  const login = await jsonFetch(`${AUTH}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!login.res.ok) refuse(`Probe login failed: ${login.res.status}`);
  const session = login.json;
  const cookie = `elsxglobal-auth-token=${encodeURIComponent(JSON.stringify(session))}`;

  const unauth = await jsonFetch(`${BASE}/api/cloud/workers?triggers=1`);
  const cronNoAuth = await jsonFetch(`${BASE}/api/platform/workers/cron-collect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });

  await db.query(
    `INSERT INTO public.cloud_workers (tenant_id, name, route_pattern, script_code, status)
     VALUES ($1, $2, $3, $4, 'running')`,
    [userId, workerName, `/${workerName}/*`, 'export default { async fetch() { return new Response("trigger-ok"); } }'],
  );
  const worker = await db.query(`SELECT id FROM public.cloud_workers WHERE name = $1`, [workerName]);
  const workerId = worker.rows[0].id;

  const listed = await jsonFetch(`${BASE}/api/cloud/workers?triggers=1&attachable=1&id=${encodeURIComponent(workerId)}`, {
    headers: { cookie },
  });

  const createdTrigger = await jsonFetch(`${BASE}/api/cloud/workers`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'create_trigger',
      workerId,
      type: 'cron',
      triggerName: 'every-minute',
      cron: '* * * * *',
    }),
  });
  const triggerId = dataOf(createdTrigger.json).trigger?.id;

  const disabled = await jsonFetch(`${BASE}/api/cloud/workers`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'set_trigger_enabled',
      workerId,
      triggerId,
      enabled: false,
    }),
  });

  const collectDisabled = await jsonFetch(`${BASE}/api/platform/workers/cron-collect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-secret': ADMIN, cookie },
    body: '{}',
  });
  const afterDisabled = await db.query(
    `SELECT last_fired_at, enabled FROM public.cloud_worker_triggers WHERE id = $1`,
    [triggerId],
  );

  const enabled = await jsonFetch(`${BASE}/api/cloud/workers`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'set_trigger_enabled',
      workerId,
      triggerId,
      enabled: true,
    }),
  });

  const collect = await jsonFetch(`${BASE}/api/platform/workers/cron-collect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-secret': ADMIN, cookie },
    body: '{}',
  });
  const afterFire = await db.query(
    `SELECT last_fired_at, last_status_code, enabled FROM public.cloud_worker_triggers WHERE id = $1`,
    [triggerId],
  );
  const cronLogs = await db.query(
    `SELECT method, status_code, message FROM public.cloud_worker_logs
     WHERE worker_id = $1 AND method = 'CRON'
     ORDER BY timestamp DESC LIMIT 3`,
    [workerId],
  );

  const httpOff = await jsonFetch(`${BASE}/api/cloud/workers`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'set_trigger_enabled',
      workerId,
      type: 'http',
      enabled: false,
    }),
  });
  const publicHttp = await jsonFetch(`${BASE}/w/${encodeURIComponent(workerName)}/`);
  const cronHttp = await jsonFetch(`${BASE}/w/${encodeURIComponent(workerName)}/`, {
    headers: { 'x-vaulthost-cron-secret': ADMIN },
  });

  const report = {
    unauthTriggers: unauth.res.status,
    cronCollectNoAuth: cronNoAuth.res.status,
    listTriggers: listed.res.status,
    createTrigger: createdTrigger.res.status,
    disableCron: disabled.res.status,
    collectWhileDisabled: dataOf(collectDisabled.json),
    lastFiredWhileDisabled: afterDisabled.rows[0]?.last_fired_at || null,
    enableCron: enabled.res.status,
    collect: { status: collect.res.status, ...dataOf(collect.json) },
    lastFiredAt: afterFire.rows[0]?.last_fired_at || null,
    lastStatusCode: afterFire.rows[0]?.last_status_code || null,
    cronLogs: cronLogs.rows,
    disableHttp: httpOff.res.status,
    publicHttpDisabled: publicHttp.res.status,
    cronHttpWhileHttpDisabled: cronHttp.res.status,
    workerName,
  };

  console.log(JSON.stringify(report, null, 2));

  const failures = [];
  if (unauth.res.status !== 401) failures.push('unauth triggers should be 401');
  if (cronNoAuth.res.status !== 401 && cronNoAuth.res.status !== 403) {
    failures.push('cron collect without secret should be 401 or 403');
  }
  if (listed.res.status !== 200) failures.push(`list triggers ${listed.res.status}`);
  if (createdTrigger.res.status !== 200) failures.push(`create trigger ${createdTrigger.res.status} ${createdTrigger.text.slice(0, 180)}`);
  if (afterDisabled.rows[0]?.last_fired_at) failures.push('disabled cron recorded a fire');
  if (!afterFire.rows[0]?.last_fired_at) failures.push('enabled cron did not record last_fired_at');
  if (!cronLogs.rows.length) failures.push('no CRON log row');
  if (publicHttp.res.status !== 423) failures.push(`disabled HTTP should be 423, got ${publicHttp.res.status}`);
  if (cronHttp.res.status !== 200) failures.push(`trusted cron invoke should be 200, got ${cronHttp.res.status}`);

  await db.end();
  if (failures.length) {
    console.error('[worker-trigger-probe] failed', failures);
    process.exit(1);
  }
  console.log('[worker-trigger-probe] ok');
}

main().catch((error) => {
  console.error('[worker-trigger-probe]', error instanceof Error ? error.message : error);
  process.exit(1);
});
