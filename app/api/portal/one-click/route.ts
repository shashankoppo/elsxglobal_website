import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { ONE_CLICK_APPS, oneClickApp } from '@/lib/deploy/one-click';
import { execOverSsh } from '@/lib/deploy/remote-exec';
import { blockUnpaidCloudCreate } from '@/lib/billing/entitlement';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const admin = createServiceClient();
  const { data: services } = await admin
    .from('hosting_services')
    .select('id, plan_name, status, ip_address, hostname, specs_json')
    .eq('user_id', data.user.id)
    .order('created_at', { ascending: false });
  return NextResponse.json({ apps: ONE_CLICK_APPS, services: services || [] });
}

export async function POST(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const blocked = await blockUnpaidCloudCreate(data.user);
  if (blocked) return blocked;

  let serviceId = '';
  let appId = '';
  try {
    const body = await request.json();
    serviceId = String(body.serviceId || '');
    appId = String(body.appId || '');
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const app = oneClickApp(appId);
  if (!app || !serviceId) {
    return NextResponse.json({ error: 'Choose a server you own and an app from the catalog' }, { status: 400 });
  }

  const admin = createServiceClient();
  const { data: service } = await admin
    .from('hosting_services')
    .select('id, user_id, specs_json, ip_address, status, username, password, ssh_port')
    .eq('id', serviceId)
    .maybeSingle();
  if (!service || service.user_id !== data.user.id) {
    return NextResponse.json({ error: 'That server is not on this account' }, { status: 404 });
  }

  const specs = (service.specs_json && typeof service.specs_json === 'object') ? service.specs_json : {};
  const host = String(service.ip_address || '');
  const username = String(service.username || '');
  const password = String(service.password || '');
  let state = host ? 'command_ready' : 'waiting_for_address';
  let exitCode: number | null = null;
  let output = '';
  if (host && username && password) {
    try {
      const result = await execOverSsh({
        host,
        port: Number(service.ssh_port) || 22,
        username,
        password,
        command: app.command,
      });
      exitCode = result.code;
      output = [result.stdout, result.stderr].filter(Boolean).join('\n').slice(0, 4000);
      state = result.code === 0 ? 'installed' : 'failed';
    } catch (error: unknown) {
      state = 'failed';
      output = error instanceof Error ? error.message : 'SSH did not connect';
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
  const { error: updateError } = await admin
    .from('hosting_services')
    .update({ specs_json: nextSpecs, updated_at: new Date().toISOString() })
    .eq('id', service.id);
  if (updateError) {
    return NextResponse.json({ error: 'Could not save the install request' }, { status: 500 });
  }

  return NextResponse.json({
    ok: state !== 'failed',
    app: app.name,
    state,
    command: host && state !== 'installed' ? app.command : null,
    output,
    message: state === 'installed'
      ? 'The install command finished on the server.'
      : state === 'failed'
        ? 'The server was reached, or the login failed. The command output is included.'
        : host
          ? 'No password is stored for this server, so the command was saved for you to run over SSH.'
          : 'Saved. The install runs after this server has an IP address and a login.',
  });
}
