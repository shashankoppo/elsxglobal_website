/**
 * Local-harness probe for Pages/Workers Action Gateway approval.
 * Never points at production. Usage:
 *   node tools/probe-pages-workers-approval.mjs http://127.0.0.1:3000
 */
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const HARNESS_JWT = 'harness-test-jwt-secret-wave0-must-be-32chars-min';

function makeJwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

const BASE = (process.argv[2] || 'http://127.0.0.1:3000').replace(/\/+$/, '');
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(BASE)) {
  console.error('Refusing non-local probe target.');
  process.exit(2);
}

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const env = {};
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

function loadEnv() {
  const fileEnv = { ...parseEnvFile(path.join(process.cwd(), '.env')), ...parseEnvFile(path.join(process.cwd(), '.harness.env')) };
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 10 * 365 * 24 * 60 * 60;
  return {
    ...fileEnv,
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: makeJwt({ role: 'anon', iss: 'supabase', iat: now, exp }, HARNESS_JWT),
    SUPABASE_SERVICE_ROLE_KEY: makeJwt({ role: 'service_role', iss: 'supabase', iat: now, exp }, HARNESS_JWT),
  };
}

function dataOf(json) {
  if (json && typeof json === 'object' && json.data && typeof json.data === 'object') return json.data;
  return json && typeof json === 'object' ? json : {};
}

function cookieHeader(session) {
  const payload = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    expires_in: session.expires_in,
    token_type: session.token_type || 'bearer',
    user: session.user,
  });
  const encoded = encodeURIComponent(payload);
  const raw = Buffer.from(payload, 'utf8').toString('base64');
  return `elsxglobal-auth-token=${encoded}; elsxglobal-auth-token=base64-${raw}`;
}

async function api(pathname, { method = 'GET', cookie, body, secret } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body) headers['content-type'] = 'application/json';
  if (secret) headers['x-admin-secret'] = secret;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: dataOf(json) };
}

async function createStaff(admin, anonClient, stamp, label) {
  const email = `pw-staff-${label}-${stamp}@example.test`;
  const password = `Probe-${stamp}-${label}-Aa1!`;
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'admin' },
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message || `Could not create staff ${label}`);
  }
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) {
    throw new Error(signed.error?.message || `Staff ${label} login failed`);
  }
  return { userId: created.data.user.id, cookie: cookieHeader(signed.data.session) };
}

async function staffApprove(cookie, requestId, secret) {
  return api('/api/action-gateway/approvals', {
    method: 'POST',
    cookie,
    body: {
      action: 'approve',
      requestId,
      staff2FaToken: secret,
    },
  });
}

async function main() {
  const env = loadEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = env.ADMIN_SECRET;
  if (!url || !anon || !service) throw new Error('Local Supabase keys are missing from .env');
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('Refusing non-local Supabase URL');

  const stamp = Date.now().toString(36);
  const email = `pw-approval-${stamp}@example.test`;
  const password = `Probe-${stamp}-Aa1!`;
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) throw new Error(created.error?.message || 'Could not create probe user');
  const userId = created.data.user.id;

  const pagesPlan = 'pages-starter';
  const workersPlan = 'workers-starter';
  await admin.from('hosting_orders').insert([
    {
      user_id: userId,
      plan_id: pagesPlan,
      plan_name: 'VaultPages Starter',
      plan_tier: 'starter',
      status: 'active',
      payment_status: 'paid',
    },
    {
      user_id: userId,
      plan_id: workersPlan,
      plan_name: 'Workers Starter',
      plan_tier: 'starter',
      status: 'active',
      payment_status: 'paid',
    },
  ]);

  const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error(signed.error?.message || 'Probe login failed');
  const cookie = cookieHeader(signed.data.session);
  const staffA = await createStaff(admin, anonClient, stamp, 'a');
  const staffB = await createStaff(admin, anonClient, stamp, 'b');

  const report = [];
  const failures = [];
  function expect(step, ok, detail) {
    if (!ok) failures.push({ step, detail });
  }

  const pagesName = `pw-pages-${stamp}`.slice(0, 40);
  const createHold = await api('/api/cloud/pages', {
    method: 'POST',
    cookie,
    body: {
      action: 'create',
      name: pagesName,
      gitRepo: 'https://github.com/elsxglobal/probe-pages',
      branch: 'main',
      buildCommand: 'npm run build',
      outputDir: '.next',
    },
  });
  report.push({
    step: 'pages.create.hold',
    status: createHold.status,
    gateway: createHold.data.status,
    intentId: Boolean(createHold.data.intentId),
  });
  expect('pages.create.hold', createHold.status === 202 && createHold.data.status === 'require_confirmation', createHold);
  const listedBefore = await api('/api/cloud/pages', { cookie });
  const existedBefore = (listedBefore.data.projects || []).some((row) => row.name === pagesName);
  report.push({ step: 'pages.create.absent-before-confirm', absent: !existedBefore });
  expect('pages.create.absent-before-confirm', !existedBefore, listedBefore.data);

  const token = createHold.data.diffPreview?.confirmationToken;
  const createDone = await api('/api/cloud/pages', {
    method: 'POST',
    cookie,
    body: {
      action: 'create',
      name: pagesName,
      gitRepo: 'https://github.com/elsxglobal/probe-pages',
      branch: 'main',
      buildCommand: 'npm run build',
      outputDir: '.next',
      options: { confirmationToken: token, intentId: createHold.data.intentId },
    },
  });
  const listedAfter = await api('/api/cloud/pages', { cookie });
  const project = (listedAfter.data.projects || []).find((row) => row.name === pagesName);
  report.push({
    step: 'pages.create.confirm',
    status: createDone.status,
    exists: Boolean(project),
  });
  expect('pages.create.confirm', createDone.status === 200 && Boolean(project), createDone);

  if (project) {
    const deployHold = await api('/api/cloud/pages', {
      method: 'PUT',
      cookie,
      body: { action: 'deploy', id: project.id, projectId: project.id },
    });
    report.push({
      step: 'pages.deploy.hold',
      status: deployHold.status,
      gateway: deployHold.data.status,
    });
    expect('pages.deploy.hold', deployHold.status === 401 && deployHold.data.status === 'require_step_up_auth', deployHold);
    const deployDone = await api('/api/cloud/pages', {
      method: 'PUT',
      cookie,
      body: {
        action: 'deploy',
        id: project.id,
        projectId: project.id,
        options: { stepUpAuthToken: secret, intentId: deployHold.data.intentId },
      },
    });
    const detail = await api(`/api/cloud/pages?id=${encodeURIComponent(project.id)}`, { cookie });
    report.push({
      step: 'pages.deploy.confirm',
      status: deployDone.status,
      deployments: Array.isArray(detail.data.deployments) ? detail.data.deployments.length : 0,
    });
    expect(
      'pages.deploy.confirm',
      deployDone.status === 200 && Array.isArray(detail.data.deployments) && detail.data.deployments.length > 0,
      deployDone,
    );

    const deleteHold = await api(`/api/cloud/pages?id=${encodeURIComponent(project.id)}`, {
      method: 'DELETE',
      cookie,
      body: { options: {} },
    });
    report.push({
      step: 'pages.delete.hold',
      status: deleteHold.status,
      gateway: deleteHold.data.status,
      requestId: Boolean(deleteHold.data.approvalRequestId),
    });
    expect(
      'pages.delete.hold',
      deleteHold.status === 202 && deleteHold.data.status === 'enqueued_for_approval' && Boolean(deleteHold.data.approvalRequestId),
      deleteHold,
    );
    const stillThere = await api(`/api/cloud/pages?id=${encodeURIComponent(project.id)}`, { cookie });
    report.push({ step: 'pages.delete.still-present-before-staff', status: stillThere.status });
    expect('pages.delete.still-present-before-staff', stillThere.status === 200, stillThere);

    if (deleteHold.data.approvalRequestId && secret) {
      const first = await staffApprove(staffA.cookie, deleteHold.data.approvalRequestId, secret);
      const second = await staffApprove(staffB.cookie, deleteHold.data.approvalRequestId, secret);
      const gone = await api(`/api/cloud/pages?id=${encodeURIComponent(project.id)}`, { cookie });
      report.push({
        step: 'pages.delete.staff',
        first: first.status,
        second: second.status,
        gone: gone.status === 404,
        firstError: first.status === 200 ? null : first.json,
        secondError: second.status === 200 ? null : second.json,
      });
      expect('pages.delete.staff', first.status === 200 && second.status === 200 && gone.status === 404, {
        first,
        second,
        gone,
      });
    } else {
      expect('pages.delete.staff', false, 'missing approval request or ADMIN_SECRET');
    }
  } else {
    expect('pages.create.confirm', false, 'project missing after confirm');
  }

  const workerName = `pw-wrk-${stamp}`.slice(0, 40);
  const workerHold = await api('/api/cloud/workers', {
    method: 'POST',
    cookie,
    body: {
      action: 'create_worker',
      name: workerName,
      route: `/w/${workerName}/`,
      script: 'export default { async fetch() { return new Response("ok"); } }',
    },
  });
  report.push({
    step: 'workers.create.hold',
    status: workerHold.status,
    gateway: workerHold.data.status,
  });
  expect('workers.create.hold', workerHold.status === 401 && workerHold.data.status === 'require_step_up_auth', workerHold);
  const workersBefore = await api('/api/cloud/workers', { cookie });
  report.push({
    step: 'workers.create.absent-before-confirm',
    absent: !(workersBefore.data.workers || []).some((row) => row.name === workerName),
  });
  expect(
    'workers.create.absent-before-confirm',
    !(workersBefore.data.workers || []).some((row) => row.name === workerName),
    workersBefore.data,
  );
  const workerDone = await api('/api/cloud/workers', {
    method: 'POST',
    cookie,
    body: {
      action: 'create_worker',
      name: workerName,
      route: `/w/${workerName}/`,
      script: 'export default { async fetch() { return new Response("ok"); } }',
      options: {
        confirmationToken: workerHold.data.diffPreview?.confirmationToken,
        stepUpAuthToken: secret,
        intentId: workerHold.data.intentId,
      },
    },
  });
  const workersAfter = await api('/api/cloud/workers', { cookie });
  const worker = (workersAfter.data.workers || []).find((row) => row.name === workerName);
  report.push({
    step: 'workers.create.confirm',
    status: workerDone.status,
    exists: Boolean(worker),
  });
  expect('workers.create.confirm', workerDone.status === 200 && Boolean(worker), workerDone);

  if (worker) {
    const workerDeleteHold = await api(`/api/cloud/workers?id=${encodeURIComponent(worker.id)}`, {
      method: 'DELETE',
      cookie,
      body: { options: {} },
    });
    report.push({
      step: 'workers.delete.hold',
      status: workerDeleteHold.status,
      gateway: workerDeleteHold.data.status,
      requestId: Boolean(workerDeleteHold.data.approvalRequestId),
    });
    expect(
      'workers.delete.hold',
      workerDeleteHold.status === 202 &&
        workerDeleteHold.data.status === 'enqueued_for_approval' &&
        Boolean(workerDeleteHold.data.approvalRequestId),
      workerDeleteHold,
    );
    if (workerDeleteHold.data.approvalRequestId && secret) {
      const first = await staffApprove(staffA.cookie, workerDeleteHold.data.approvalRequestId, secret);
      const second = await staffApprove(staffB.cookie, workerDeleteHold.data.approvalRequestId, secret);
      const workerGone = await api(`/api/cloud/workers?id=${encodeURIComponent(worker.id)}`, { cookie });
      report.push({
        step: 'workers.delete.staff',
        first: first.status,
        second: second.status,
        gone: workerGone.status === 404,
        firstError: first.status === 200 ? null : first.json,
        secondError: second.status === 200 ? null : second.json,
      });
      expect('workers.delete.staff', first.status === 200 && second.status === 200 && workerGone.status === 404, {
        first,
        second,
        workerGone,
      });
    } else {
      expect('workers.delete.staff', false, 'missing worker approval request or ADMIN_SECRET');
    }
  } else {
    expect('workers.create.confirm', false, 'worker missing after confirm');
  }

  await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  await admin.auth.admin.deleteUser(staffA.userId).catch(() => undefined);
  await admin.auth.admin.deleteUser(staffB.userId).catch(() => undefined);
  console.log(JSON.stringify({ base: BASE, report, failures }, null, 2));
  if (failures.length) process.exit(1);
}

main().catch((err) => {
  const cause = err && typeof err === 'object' && 'cause' in err ? err.cause : null;
  console.error(err instanceof Error ? err.message : err);
  if (cause) console.error(cause);
  process.exit(1);
});
