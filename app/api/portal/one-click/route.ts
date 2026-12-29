import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { oneClickApp, publicOneClickApps } from '@/lib/deploy/one-click';
import { execOverSsh } from '@/lib/deploy/remote-exec';
import { blockUnpaidCloudCreate } from '@/lib/billing/entitlement';
import { resolveAccessFields } from '@/lib/console/accessFields';
import { publicPanelError } from '@/lib/http/public-error';
import { asText, isUuid } from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_ONE_CLICK_INSTALL_SELECT,
  CUSTOMER_ONE_CLICK_LIST_SELECT,
  customerMayReceiveCredentials,
  customerOwnsService,
  customerSafeServiceRows,
} from '@/lib/portal/customerServices';
import { listAccessibleOwnerIds, resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

type ServiceRow = Record<string, unknown>;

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

export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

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

  if (listError || orgRes.error) {
    return NextResponse.json({ error: 'Could not load servers' }, { status: 500 });
  }

  const payload = {
    apps: publicOneClickApps(),
    services: customerSafeServiceRows(services || []).map((row) => ({
      id: row.id,
      plan_name: row.plan_name,
      status: row.status,
      ip_address: row.ip_address,
      hostname: row.hostname,
    })),
  };
  if (oneClickPayloadLeaksSecret(payload)) {
    return NextResponse.json({ error: 'Could not load servers' }, { status: 500 });
  }
  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const blocked = await blockUnpaidCloudCreate(data.user, { category: 'vps' });
  if (blocked) return blocked;

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const serviceId = String(body.serviceId || '');
  const appId = String(body.appId || '');
  const app = oneClickApp(appId);
  if (!app || !serviceId) {
    return NextResponse.json({ error: 'Choose a server you own and an app from the catalog' }, { status: 400 });
  }
  if (!isUuid(serviceId)) {
    return NextResponse.json({ error: 'That server is not on this account' }, { status: 404 });
  }

  const { data: service, error: loadError } = await session
    .from('hosting_services')
    .select(CUSTOMER_ONE_CLICK_INSTALL_SELECT)
    .eq('id', serviceId)
    .maybeSingle();

  if (loadError) {
    return NextResponse.json({ error: 'This server could not be loaded.' }, { status: 500 });
  }
  const grant = service
    ? customerOwnsService(service as ServiceRow, data.user.id)
      ? { allowed: true, mayOperate: true, mayCredentials: true }
      : await resolveCustomerServiceAccess(session, service as ServiceRow, data.user.id)
    : { allowed: false, mayOperate: false, mayCredentials: false };
  if (!service || !grant.allowed || !grant.mayOperate) {
    return NextResponse.json({ error: 'That server is not on this account' }, { status: 404 });
  }

  if (app.kind !== 'helper' && !customerMayReceiveCredentials(service as ServiceRow, data.user.id, grant)) {
    return NextResponse.json(
      { error: 'Credentials for this server have not been delivered yet.' },
      { status: 409 },
    );
  }

  if (app.kind === 'helper') {
    const { ProvisioningEngine } = await import('@/lib/provisioning/ProvisioningEngine');
    const specs =
      service.specs_json && typeof service.specs_json === 'object'
        ? (service.specs_json as Record<string, unknown>)
        : {};
    await session
      .from('hosting_services')
      .update({
        specs_json: { ...specs, one_click_app: app.id },
        updated_at: new Date().toISOString(),
      })
      .eq('id', service.id);
    try {
      await ProvisioningEngine.provisionService(String(service.id));
      return NextResponse.json({
        ok: true,
        app: app.name,
        state: 'installed',
        command: null,
        output: '',
        message: 'The selected app container was created on the host.',
      });
    } catch {
      return NextResponse.json({
        ok: true,
        app: app.name,
        state: 'queued',
        command: null,
        output: '',
        message: 'The app is saved. Container create runs when the Proxmox host SSH login is configured.',
      });
    }
  }

  const recordedHost = recordedInstallHost(service as ServiceRow);
  const requestedHost = clientRequestedHost(body);
  if (requestedHost && requestedHost.toLowerCase() !== recordedHost.toLowerCase()) {
    return NextResponse.json(
      { error: 'Installs run only on the address recorded for this server.' },
      { status: 400 },
    );
  }

  const specs =
    service.specs_json && typeof service.specs_json === 'object'
      ? (service.specs_json as Record<string, unknown>)
      : {};
  const access = resolveAccessFields({
    notes: service.manual_setup_notes,
    password: service.password,
    login: service.username,
  });
  const username = access.login || asText(service.username);
  const password = access.password || asText(service.password);

  let state = recordedHost ? 'command_ready' : 'waiting_for_address';
  let exitCode: number | null = null;
  let output = '';
  if (recordedHost && username && password) {
    try {
      const result = await execOverSsh({
        host: recordedHost,
        port: Number(service.ssh_port) || 22,
        username,
        password,
        command: app.command,
      });
      exitCode = result.code;
      output = redactSecret(
        [result.stdout, result.stderr].filter(Boolean).join('\n').slice(0, 4000),
        password,
      );
      state = result.code === 0 ? 'installed' : 'failed';
    } catch (sshError: unknown) {
      state = 'failed';
      output = redactSecret(publicPanelError(sshError, 'SSH did not connect'), password);
    }
  }

  const nextSpecs = {
    ...specs,
    one_click: {
      appId: app.id,
      name: app.name,
      command: app.command,
      requested_at: new Date().toISOString(),
      state,
      exit_code: exitCode,
    },
  };
  const { error: updateError } = await session
    .from('hosting_services')
    .update({ specs_json: nextSpecs, updated_at: new Date().toISOString() })
    .eq('id', service.id);
  if (updateError) {
    return NextResponse.json({ error: 'Could not save the install request' }, { status: 500 });
  }

  const payload = {
    ok: state !== 'failed',
    app: app.name,
    state,
    command: recordedHost && state !== 'installed' ? app.command : null,
    output,
    message:
      state === 'installed'
        ? 'The install command finished on the server.'
        : state === 'failed'
          ? 'The server was reached, or the login failed. The command output is included.'
          : recordedHost
            ? 'No password is stored for this server, so the command was saved for you to run over SSH.'
            : 'Saved. The install runs after this server has an IP address and a login.',
  };
  if (oneClickPayloadLeaksSecret(payload, password)) {
    return NextResponse.json({ error: 'Could not complete the install request' }, { status: 500 });
  }
  return NextResponse.json(payload);
}
