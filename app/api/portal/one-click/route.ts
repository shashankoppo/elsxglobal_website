import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { oneClickApp, publicOneClickApps } from '@/lib/deploy/one-click';
import { catalogApp } from '@/lib/deploy/app-catalog';
import {
  JOB_MARKER,
  actionCommand,
  appUrl,
  installScript,
  launchJobCommand,
  parseInstallOptions,
  parseStatus,
  type AppAction,
} from '@/lib/deploy/installer';
import { readInstalls, requestedCheckoutApp, serverRamMb, withInstall, type AppInstall } from '@/lib/deploy/installs';
import { execOverSsh } from '@/lib/deploy/remote-exec';
import { resolveServerAccess } from '@/lib/console/accessFields';
import { publicPanelError } from '@/lib/http/public-error';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { getPlan, type PlanCategory } from '@/lib/platform/plan-registry';
import { asText, isUuid, planAllocation } from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_ONE_CLICK_INSTALL_SELECT,
  CUSTOMER_ONE_CLICK_LIST_SELECT,
  customerMayReceiveCredentials,
  customerOwnsService,
  customerSafeServiceRows,
} from '@/lib/portal/customerServices';
import { listAccessibleOwnerIds, resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

type ServiceRow = Record<string, unknown>;

const SERVER_CATEGORIES = new Set<PlanCategory>(['vps', 'cloud_vps', 'dedicated']);
const ACTIONS = new Set<AppAction>(['start', 'stop', 'restart', 'update', 'remove', 'logs', 'status', 'secrets']);

/**
 * One-click GET/POST use the user-scoped client.
 * RLS already lets the owner SELECT their hosting_services row, including
 * password, so a service-role client is not required. The password is loaded
 * only after ownership and delivery checks, used solely for SSH, and never
 * written into JSON.
 */

function recordedInstallHost(service: ServiceRow): string {
  const raw = asText(service.ip_address) || asText(service.hostname) || asText(service.domain);
  if (!raw || /[\s/@\\]/.test(raw) || /:\/\//.test(raw)) return '';
  return raw;
}

function clientRequestedHost(body: Record<string, unknown>): string {
  return (
    asText(body.host) ||
    asText(body.hostname) ||
    asText(body.ip) ||
    asText(body.ip_address) ||
    asText(body.target)
  );
}

function redactSecret(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join('[redacted]');
}

function oneClickPayloadLeaksSecret(payload: unknown, secret?: string): boolean {
  const text = JSON.stringify(payload ?? {});
  if (/"(console_)?password"\s*:/i.test(text) || /"manual_setup_notes"\s*:/i.test(text)) return true;
  if (secret && secret.length >= 4 && text.includes(secret)) return true;
  return false;
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function serverCategory(service: ServiceRow): PlanCategory | null {
  return getPlan(asText(service.plan_id))?.category || null;
}

function isServer(service: ServiceRow): boolean {
  const category = serverCategory(service);
  if (category) return SERVER_CATEGORIES.has(category);
  return Boolean(asText(service.ip_address));
}

function planRamMb(service: ServiceRow): number | null {
  const match = /(\d+(?:\.\d+)?)\s*(GB|MB)/i.exec(planAllocation(service).ram);
  if (!match) return null;
  return Math.round(Number(match[1]) * (match[2].toUpperCase() === 'GB' ? 1024 : 1));
}

function specsOf(service: ServiceRow): Record<string, unknown> {
  return service.specs_json && typeof service.specs_json === 'object'
    ? (service.specs_json as Record<string, unknown>)
    : {};
}

async function deskGet() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return fail('Unauthorized', 401);

  const ownerIds = await listAccessibleOwnerIds(session, data.user.id);
  const { data: memberships } = await session
    .from('organization_members')
    .select('org_id')
    .eq('user_id', data.user.id)
    .eq('status', 'active');
  const orgIds = Array.from(new Set((memberships || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean))) as string[];
  const [{ data: owned, error: listError }, orgRes] = await Promise.all([
    session
      .from('hosting_services')
      .select(CUSTOMER_ONE_CLICK_LIST_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false }),
    orgIds.length
      ? session
          .from('hosting_services')
          .select(CUSTOMER_ONE_CLICK_LIST_SELECT)
          .in('org_id', orgIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const seen = new Set<string>();
  const services = [...(owned || []), ...(orgRes.data || [])].filter((row) => {
    const id = String((row as { id?: string }).id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  if (listError || orgRes.error) return fail('Could not load servers', 500);

  const payload = {
    apps: publicOneClickApps(),
    services: customerSafeServiceRows(services || [])
      .filter(isServer)
      .map((row) => ({
        id: row.id,
        plan_name: row.plan_name,
        status: row.status,
        setup_status: row.setup_status,
        ip_address: row.ip_address,
        hostname: row.hostname,
        os: row.os_template,
        ramMb: serverRamMb(row.specs_json) ?? planRamMb(row),
        installs: readInstalls(row.specs_json),
        requestedApp: requestedCheckoutApp(row.specs_json),
      })),
  };
  if (oneClickPayloadLeaksSecret(payload)) return fail('Could not load servers', 500);
  return NextResponse.json(payload);
}

async function deskPost(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return fail('Unauthorized', 401);

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return fail('Invalid JSON', 400);
  }

  const serviceId = String(body.serviceId || '');
  const appId = String(body.appId || '');
  const action = String(body.action || 'install');
  const listed = oneClickApp(appId);
  if (!listed || !serviceId) return fail('Choose a server you own and an app from the catalog', 400);
  const app = listed.kind === 'guest' ? catalogApp(listed.id) : undefined;
  if (!app) return fail('This app is no longer offered. Choose an app from the catalog.', 400);
  if (action !== 'install' && !ACTIONS.has(action as AppAction)) return fail('Unsupported action', 400);
  if (!isUuid(serviceId)) return fail('That server is not on this account', 404);

  const budget = consumeRateLimit(`one-click:${data.user.id}:${action === 'status' ? 'poll' : 'act'}`, {
    limit: action === 'status' ? 60 : 20,
    windowMs: 60_000,
  });
  if (!budget.ok) return fail('Too many requests. Try again in a minute.', 429);

  const { data: service, error: loadError } = await session
    .from('hosting_services')
    .select(CUSTOMER_ONE_CLICK_INSTALL_SELECT)
    .eq('id', serviceId)
    .maybeSingle();

  if (loadError) return fail('This server could not be loaded.', 500);
  const grant = service
    ? customerOwnsService(service as ServiceRow, data.user.id)
      ? { allowed: true, mayOperate: true, mayCredentials: true }
      : await resolveCustomerServiceAccess(session, service as ServiceRow, data.user.id)
    : { allowed: false, mayOperate: false, mayCredentials: false };
  if (!service || !grant.allowed || !grant.mayOperate) return fail('That server is not on this account', 404);

  const row = service as ServiceRow;
  const category = serverCategory(row);
  if (category && !SERVER_CATEGORIES.has(category)) return fail('Apps install only on VPS, cloud, or dedicated servers.', 400);
  if (!category && !asText(row.ip_address)) return fail('Apps install only on VPS, cloud, or dedicated servers.', 400);
  // The server record itself is the entitlement: only active, delivered servers reach SSH below.

  if (!customerMayReceiveCredentials(row, data.user.id, grant)) {
    return fail('Credentials for this server have not been delivered yet.', 409);
  }
  if (!['active', 'running'].includes(asText(row.status).toLowerCase())) return fail('This server is not active.', 409);
  if (/windows/i.test(asText(row.os_template))) return fail('One-click apps need a Linux server.', 400);

  const recordedHost = recordedInstallHost(row);
  const requestedHost = clientRequestedHost(body);
  if (requestedHost && requestedHost.toLowerCase() !== recordedHost.toLowerCase()) {
    return fail('Installs run only on the address recorded for this server.', 400);
  }

  const access = resolveServerAccess(row);
  const username = access.login || asText(row.username);
  const password = access.password || asText(row.password);
  const specs = specsOf(row);
  const installs = readInstalls(specs);
  const current = installs.find((item) => item.appId === app.id);
  const now = new Date().toISOString();

  const run = (command: string, timeoutMs = 45_000) =>
    execOverSsh({ host: recordedHost, port: Number(row.ssh_port) || 22, username, password, command, timeoutMs });

  const save = async (next: AppInstall[]) => {
    const { data: saved, error: updateError } = await session
      .from('hosting_services')
      .update({ specs_json: { ...specs, one_click_apps: next }, updated_at: new Date().toISOString() })
      .eq('id', serviceId)
      .select('id');
    return !updateError && !(Array.isArray(saved) && saved.length === 0);
  };

  const respond = (payload: Record<string, unknown>) =>
    oneClickPayloadLeaksSecret(payload, password)
      ? fail('Could not complete the install request', 500)
      : NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });

  if (action === 'install') {
    const parsed = parseInstallOptions(app, body, recordedHost);
    if (!parsed.ok) return fail(parsed.error, 400);
    const options = parsed.options;
    const clash = installs.find(
      (item) => item.appId !== app.id && item.state !== 'failed' && options.port > 0 && item.port === options.port,
    );
    if (clash) return fail(`Port ${options.port} is used by ${clash.name}. Choose another port.`, 409);
    if (options.domain && installs.some((item) => item.appId !== app.id && item.domain === options.domain)) {
      return fail('That domain is already attached to another app on this server.', 409);
    }
    if (current?.state === 'installing' && Date.now() - Date.parse(current.updatedAt) < 30 * 60_000) {
      return fail(`${app.name} is already installing.`, 409);
    }

    const base: AppInstall = {
      appId: app.id,
      name: app.name,
      state: 'installing',
      port: options.port,
      expose: options.expose,
      domain: options.domain,
      url: options.port ? appUrl(options) : '',
      requestedAt: now,
      updatedAt: now,
      exitCode: null,
    };

    if (!recordedHost || !username || !password) {
      const manual = { ...base, state: 'manual' as const };
      const next = withInstall(installs, manual);
      if (!(await save(next))) return fail('Could not save the install request', 500);
      return respond({
        ok: true,
        install: manual,
        installs: next,
        script: installScript(app, options),
        message: 'No SSH login is stored for this server. Run this script on the server as root.',
      });
    }

    let output = '';
    let started = false;
    let code: number | null = null;
    try {
      const result = await run(launchJobCommand(app, options));
      code = result.code;
      output = redactSecret([result.stdout, result.stderr].filter(Boolean).join('\n').slice(0, 4000), password);
      started = result.code === 0 && result.stdout.includes(JOB_MARKER);
    } catch (sshError: unknown) {
      output = redactSecret(publicPanelError(sshError, 'SSH did not connect'), password);
    }
    const install: AppInstall = started ? base : { ...base, state: 'failed', exitCode: code ?? 1 };
    const next = withInstall(installs, install);
    if (!(await save(next))) return fail('Could not save the install request', 500);
    return respond({
      ok: started,
      state: install.state,
      install,
      installs: next,
      output: started ? '' : output,
      script: started ? null : installScript(app, options),
      message: started ? `${app.name} is installing on the server.` : `${app.name} could not be started on the server.`,
    });
  }

  if (!current) return fail('That app is not installed on this server.', 404);
  const verb = action as AppAction;
  if (app.native && !['status', 'logs', 'remove'].includes(verb)) return fail('This stack is managed on the host itself.', 400);
  if (current.state === 'installing' && verb !== 'status') return fail('Wait for the install to finish.', 409);
  if (!recordedHost || !username || !password) {
    if (verb === 'remove') {
      const next = installs.filter((item) => item.appId !== app.id);
      if (!(await save(next))) return fail('Could not update the app list', 500);
      return respond({ ok: true, installs: next, message: `${app.name} was removed from this list.` });
    }
    return fail('No SSH login is stored for this server.', 409);
  }

  let result: { code: number; stdout: string; stderr: string };
  try {
    result = await run(actionCommand(app, verb), verb === 'update' ? 120_000 : 45_000);
  } catch (sshError: unknown) {
    return fail(redactSecret(publicPanelError(sshError, 'SSH did not connect'), password), 502);
  }
  const output = redactSecret([result.stdout, result.stderr].filter(Boolean).join('\n').slice(-8000), password);

  if (verb === 'status') {
    const status = parseStatus(result.stdout);
    if (result.code !== 0 && status.state !== 'missing') return fail(output || 'Could not read app status.', 502);
    if (status.state === 'missing') {
      const next = installs.filter((item) => item.appId !== app.id);
      await save(next);
      return respond({ ok: true, installs: next, message: `${app.name} is no longer on the server.` });
    }
    const install: AppInstall = { ...current, state: status.state, exitCode: status.code, updatedAt: now };
    const next = installs.map((item) => (item.appId === app.id ? install : item));
    if (install.state !== current.state || install.exitCode !== current.exitCode) await save(next);
    return respond({ ok: true, state: install.state, install, installs: next, output: redactSecret(status.log, password) });
  }
  if (verb === 'logs') return respond({ ok: result.code === 0, output });
  if (verb === 'secrets') {
    const secrets = result.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^[A-Z0-9_]+=/.test(line))
      .map((line) => {
        const at = line.indexOf('=');
        return { name: line.slice(0, at), value: line.slice(at + 1) };
      });
    return respond({ ok: result.code === 0, secrets });
  }
  if (result.code !== 0 && !(verb === 'remove' && result.stdout.includes('VH_MISSING'))) {
    return respond({ ok: false, output, message: `${app.name} did not ${verb}.` });
  }
  const next =
    verb === 'remove'
      ? installs.filter((item) => item.appId !== app.id)
      : installs.map((item) =>
          item.appId === app.id
            ? { ...item, state: verb === 'stop' ? ('stopped' as const) : ('installed' as const), updatedAt: now }
            : item,
        );
  if (!(await save(next))) return fail('Could not update the app list', 500);
  const done: Record<string, string> = { start: 'started', stop: 'stopped', restart: 'restarted', update: 'updated', remove: 'removed' };
  return respond({ ok: true, installs: next, message: `${app.name} ${done[verb]}.` });
}

const handlers = withDeskEvents('desk.services', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
