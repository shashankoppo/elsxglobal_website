export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/resilientClient';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import { PowerDNSClient } from '@/lib/dns/powerdns';
import { deleteMailbox, provisionMailbox } from '@/lib/provisioning/mail';
import { publicPanelError } from '@/lib/http/public-error';
import { metricsPayloadLeaksSecret } from '@/lib/provisioning/metricsSelect';
import {
  asText,
  isUuid,
  liveHypervisorAdapter,
  staffManagedService,
  type ServiceRow,
} from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_SERVER_ACTION_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT,
  customerMayReceiveCredentials,
  customerOwnsService,
  customerSafeServiceRow,
  customerServicesPayloadLeaksSecret,
} from '@/lib/portal/customerServices';
import {

  resolveCustomerServiceAccess,
  type CustomerServiceAccess,
} from '@/lib/portal/serviceAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

/**
 * Customer server-action uses the signed-in session client. RLS already
 * lets the owner read and write their hosting_services row. Credential
 * columns stay on the server for delivery checks. List/GET JSON never
 * echoes stored hosting passwords.
 */

type SessionClient = {
  auth: { getUser: (jwt?: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }> };
  from: (table: string) => any; /* PostgREST query builder is untyped at this boundary */
};

function jsonError(error: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

function leakOrOk(payload: unknown, allowOneTimePassword = false) {
  if (allowOneTimePassword) {
    const clone = payload && typeof payload === 'object' ? { ...(payload as Record<string, unknown>) } : {};
    delete clone.password;
    if (customerServicesPayloadLeaksSecret(clone) || metricsPayloadLeaksSecret(clone)) {
      return jsonError('The action could not be completed.', 500);
    }
    return null;
  }
  if (customerServicesPayloadLeaksSecret(payload) || metricsPayloadLeaksSecret(payload)) {
    return jsonError('The action could not be completed.', 500);
  }
  return null;
}

function recordedServiceHost(service: ServiceRow): string {
  return asText(service.ip_address) || asText(service.hostname) || asText(service.domain);
}

function clientRequestedHost(body: Record<string, unknown>): string {
  return asText(body.host) || asText(body.hostname) || asText(body.ip) || asText(body.ip_address);
}

function mailboxPublicRow(row: Record<string, unknown> | null) {
  if (!row) return null;
  const { password_hash: _hash, password: _password, ...safe } = row;
  return safe;
}

async function resolveOwner(request: Request): Promise<
  | { ok: true; supabase: SessionClient; userId: string }
  | { ok: false; response: NextResponse }
> {
  const cookieAuth = await requireAuth();
  if (cookieAuth.ok) {
    return { ok: true, supabase: cookieAuth.supabase as unknown as SessionClient, userId: cookieAuth.userId };
  }

  const header = request.headers.get('Authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY;
  if (!url || !anon) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const supabase = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { ok: true, supabase: supabase as unknown as SessionClient, userId: data.user.id };
}

async function loadOwnedService(
  supabase: SessionClient,
  serviceId: string,
  userId: string,
  columns: string,
  need: 'read' | 'operate' = 'read',
): Promise<{ service: ServiceRow; access: CustomerServiceAccess } | { response: NextResponse }> {
  if (!isUuid(serviceId)) {
    return { response: jsonError('Service not found', 404) };
  }

  const owned = await supabase
    .from('hosting_services')
    .select(columns)
    .eq('id', serviceId)
    .eq('user_id', userId)
    .maybeSingle();

  if (owned.error) {
    return { response: jsonError('This service could not be loaded.', 500) };
  }

  let service = owned.data as ServiceRow | null;
  if (!service || !customerOwnsService(service, userId)) {
    const shared = await supabase
      .from('hosting_services')
      .select(columns)
      .eq('id', serviceId)
      .maybeSingle();
    if (shared.error) {
      return { response: jsonError('This service could not be loaded.', 500) };
    }
    service = (shared.data as ServiceRow | null) || null;
  }

  if (!service) {
    return { response: jsonError('Service not found', 404) };
  }

  const access = await resolveCustomerServiceAccess(supabase, service, userId);
  if (!access.allowed || (need === 'operate' && !access.mayOperate)) {
    return { response: jsonError('Service not found', 404) };
  }
  return { service, access };
}

async function deskGet(request: Request) {
  try {
    const auth = await resolveOwner(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const serviceId = searchParams.get('serviceId')?.trim() || '';
    if (!serviceId) {
      return jsonError('serviceId is required', 400);
    }

    const loaded = await loadOwnedService(auth.supabase, serviceId, auth.userId, CUSTOMER_SERVICE_LIST_SELECT);
    if ('response' in loaded) return loaded.response;

    const metrics = await ProvisioningEngine.getLiveServiceMetrics(serviceId);
    const payload = {
      ok: true,
      service: customerSafeServiceRow(loaded.service),
      metrics,
    };
    const leaked = leakOrOk(payload);
    if (leaked) return leaked;
    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error('[server-action GET] Error:', err instanceof Error ? err.message : err);
    return jsonError(publicPanelError(err, 'The service could not be loaded.'), 500);
  }
}

async function deskPost(request: Request) {
  try {
    const auth = await resolveOwner(request);
    if (!auth.ok) return auth.response;

    let body: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return jsonError('Invalid JSON', 400);
    }

    const action = String(body.action || '');
    const serviceId = String(body.serviceId || '');

    if (action === 'register_manual_server') {
      const plan_name = asText(body.plan_name) || 'Custom BYO Dedicated Server';
      const tier = asText(body.tier) || 'dedicated';
      const hostname = asText(body.hostname);
      const domain = asText(body.domain);
      const ip_address = asText(body.ip_address);
      const ipv6_address = asText(body.ipv6_address);
      const ssh_port = Number(body.ssh_port) || 22;
      const username = asText(body.username) || 'root';
      const ssh_public_key = asText(body.ssh_public_key);
      const web_console_url = asText(body.web_console_url);
      const control_panel_url = asText(body.control_panel_url);
      const os_template = asText(body.os_template) || 'ubuntu-22.04';
      const location = asText(body.location) || 'Mumbai (ap-west-in)';
      const vcpu = Number(body.vcpu) || 4;
      const ram_gb = Number(body.ram_gb) || 8;
      const disk_gb = Number(body.disk_gb) || 160;
      const manual_setup_notes = asText(body.manual_setup_notes);

      const cleanHost = (hostname || domain).trim();
      if (!cleanHost && !ip_address) {
        return jsonError('Hostname or IPv4 address is required', 400);
      }

      const accessEndpoints: Record<string, string> = {};
      if (ip_address) {
        accessEndpoints.ssh = `ssh ${username}@${ip_address} -p ${ssh_port}`;
      }
      if (web_console_url) accessEndpoints.web_console = web_console_url;
      if (control_panel_url) accessEndpoints.control_panel = control_panel_url;

      const { resolveCloudCreateOwnerId } = await import('@/lib/portal/cloudDeskAccess');
      const createdOwner = await resolveCloudCreateOwnerId(
        auth.supabase,
        auth.userId,
        body.owner_id != null ? String(body.owner_id) : null,
      );
      if (createdOwner.error) {
        return jsonError(createdOwner.error, 403);
      }

      const { data: created, error: createErr } = await auth.supabase
        .from('hosting_services')
        .insert({
          user_id: createdOwner.ownerId,
          plan_name,
          tier,
          domain: domain || cleanHost || null,
          hostname: cleanHost || null,
          ip_address: ip_address || null,
          ipv6_address: ipv6_address || null,
          ssh_port,
          username,
          ssh_public_key: ssh_public_key || null,
          web_console_url: web_console_url || null,
          control_panel_url: control_panel_url || null,
          os_template,
          location,
          provisioning_mode: 'manual',
          setup_status: ip_address ? 'ready' : 'awaiting_setup',
          adapter: 'manual',
          status: 'active',
          specs_json: { vcpu, ram_gb, disk_gb },
          access_endpoints: accessEndpoints,
          manual_setup_notes: manual_setup_notes || 'Registered manually by customer via Dedicated Access Portal.',
          next_renewal_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select(CUSTOMER_SERVICE_LIST_SELECT)
        .single();

      if (createErr) {
        console.error('[server-action create] insert failed');
        return jsonError('The service was not saved.', 500);
      }

      const payload = {
        ok: true,
        service: customerSafeServiceRow(created as Record<string, unknown>),
        message: 'Manual / BYO dedicated server registered cleanly.',
      };
      const leaked = leakOrOk(payload);
      if (leaked) return leaked;
      return NextResponse.json(payload);
    }

    if (!serviceId || !action) {
      return jsonError('serviceId and action are required', 400);
    }

    const loaded = await loadOwnedService(
      auth.supabase,
      serviceId,
      auth.userId,
      CUSTOMER_SERVER_ACTION_SELECT,
      'operate',
    );
    if ('response' in loaded) return loaded.response;
    const service = loaded.service;
    const ownerId = loaded.access.ownerId || String(service.user_id || auth.userId);

    const isManual = staffManagedService(service);

    switch (action) {
      case 'start':
      case 'unsuspend': {
        if (isManual) {
          return jsonError(
            'Power-on is staff-managed while this server has no hypervisor adapter. Open a support ticket to request start.',
            409,
            { status: 'pending_manual' },
          );
        }
        try {
          const ctx = await ProvisioningEngine.getServiceContext(serviceId);
          if (ctx.adapter.startService) {
            const started = await ctx.adapter.startService(ctx.externalId);
            if (!started.success) {
              return jsonError(publicPanelError(started.error, 'The hypervisor did not start this server.'), 502);
            }
          } else {
            await ProvisioningEngine.restartService(serviceId);
          }
        } catch (e: unknown) {
          console.warn('[server-action start]', e instanceof Error ? e.message : e);
          return jsonError(publicPanelError(e, 'The hypervisor did not start this server.'), 502);
        }
        await auth.supabase
          .from('hosting_services')
          .update({ status: 'active', updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .eq('user_id', ownerId);
        return NextResponse.json({ ok: true, status: 'active', message: 'Instance power-on applied.' });
      }

      case 'stop':
      case 'suspend': {
        if (isManual) {
          return jsonError(
            'Stop is staff-managed while this server has no hypervisor adapter. Open a support ticket to request stop.',
            409,
            { status: 'pending_manual' },
          );
        }
        try {
          await ProvisioningEngine.suspendService(serviceId);
        } catch (e: unknown) {
          console.warn('[server-action stop]', e instanceof Error ? e.message : e);
          return jsonError(publicPanelError(e, 'The hypervisor did not stop this server.'), 502);
        }
        return NextResponse.json({ ok: true, status: 'stopped', message: 'Instance stopped cleanly.' });
      }

      case 'restart':
      case 'reboot': {
        if (isManual) {
          return jsonError(
            'Reboot is staff-managed while this server has no hypervisor adapter. Open a support ticket to request restart.',
            409,
            { status: 'pending_manual' },
          );
        }
        try {
          await ProvisioningEngine.restartService(serviceId);
        } catch (e: unknown) {
          console.warn('[server-action restart]', e instanceof Error ? e.message : e);
          return jsonError(publicPanelError(e, 'The hypervisor did not restart this server.'), 502);
        }
        return NextResponse.json({ ok: true, status: 'active', message: 'Reboot command dispatched.' });
      }

      case 'snapshot':
      case 'create_backup':
      case 'request_backup': {
        const rawName = String(body.snapshotName || body.name || `backup-${new Date().toISOString().slice(0, 10)}`);
        const name = rawName.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `backup-${Date.now()}`;
        try {
          const result = await ProvisioningEngine.snapshotService(serviceId, name);
          const completed = result.status === 'completed';
          return NextResponse.json({
            ok: true,
            status: result.status,
            message: completed
              ? 'Snapshot finished on the hypervisor.'
              : 'Backup requested. This adapter does not take snapshots, so staff still run it.',
          });
        } catch (error: unknown) {
          console.error('[server-action backup]', error instanceof Error ? error.message : error);
          return jsonError(publicPanelError(error, 'The panel did not take a snapshot.'), 502, { status: 'error' });
        }
      }

      case 'update_ssh_key': {
        if (!body.sshPublicKey || typeof body.sshPublicKey !== 'string') {
          return jsonError('Valid SSH public key is required', 400);
        }
        const res = await ProvisioningEngine.updateSshKey(serviceId, body.sshPublicKey);
        if (!res.success) {
          return jsonError(publicPanelError(res.error, 'Failed to update SSH key'), 500);
        }
        return NextResponse.json({
          ok: true,
          syncedToBackend: res.syncedToBackend,
          message: res.syncedToBackend
            ? 'SSH key saved and synced via Cloud-Init.'
            : 'SSH key saved. Run Cloud-Init / paste into ~/.ssh/authorized_keys to apply immediately.',
        });
      }

      case 'reset_password': {
        if (!customerMayReceiveCredentials(service, auth.userId, loaded.access)) {
          return jsonError('Credentials for this server have not been delivered yet.', 409);
        }
        if (!liveHypervisorAdapter(service)) {
          return jsonError(
            'Password reset is staff-managed while this server has no hosting panel adapter.',
            409,
            { status: 'pending_manual' },
          );
        }
        const recordedHost = recordedServiceHost(service);
        const requestedHost = clientRequestedHost(body);
        if (requestedHost && recordedHost && requestedHost.toLowerCase() !== recordedHost.toLowerCase()) {
          return jsonError('Password reset runs only on the address recorded for this server.', 400);
        }

        const provided = typeof body.newPassword === 'string' ? body.newPassword : undefined;
        const res = await ProvisioningEngine.resetPassword(serviceId, provided);
        if (!res.success || !res.password) {
          return jsonError(publicPanelError(res.error, 'The panel did not reset the password.'), 502);
        }
        const payload = {
          ok: true,
          password: res.password,
          syncedToBackend: res.syncedToBackend,
          message: res.syncedToBackend
            ? 'Password updated on the hosting panel. Copy it now; it is shown only on this response.'
            : 'A new password was saved for this server. Copy it now; it is shown only on this response.',
        };
        const leaked = leakOrOk(payload, true);
        if (leaked) return leaked;
        const storedPassword = asText(service.password);
        if (storedPassword && storedPassword !== res.password && JSON.stringify(payload).includes(storedPassword)) {
          return jsonError('The action could not be completed.', 500);
        }
        return NextResponse.json(payload);
      }

      case 'update_hostname': {
        if (!body.hostname || typeof body.hostname !== 'string') {
          return jsonError('Hostname is required', 400);
        }
        const res = await ProvisioningEngine.updateHostname(serviceId, body.hostname);
        if (!res.success) {
          return jsonError(publicPanelError(res.error, 'Failed to update hostname'), 500);
        }
        return NextResponse.json({
          ok: true,
          syncedToBackend: res.syncedToBackend,
          message: 'Hostname / rDNS label updated.',
        });
      }

      case 'reinstall_os': {
        return jsonError(
          'OS reinstall is staff-managed. This desk does not reinstall the operating system.',
          409,
          { osReinstallLive: false, status: 'pending_manual' },
        );
      }

      case 'save_firewall_rules': {
        return jsonError(
          'Firewall changes are staff-managed. Live firewall control is not available on this service.',
          409,
          { firewallLive: false, status: 'pending_manual' },
        );
      }

      case 'save_manual_config': {
        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (body.hostname !== undefined) updates.hostname = body.hostname;
        if (body.domain !== undefined) updates.domain = body.domain;
        if (body.ip_address !== undefined) updates.ip_address = body.ip_address;
        if (body.ipv6_address !== undefined) updates.ipv6_address = body.ipv6_address;
        if (body.ssh_port !== undefined) updates.ssh_port = Number(body.ssh_port) || 22;
        if (body.username !== undefined) updates.username = body.username;
        if (body.os_template !== undefined) updates.os_template = body.os_template;
        if (body.web_console_url !== undefined) updates.web_console_url = body.web_console_url;
        if (body.control_panel_url !== undefined) updates.control_panel_url = body.control_panel_url;
        if (body.manual_setup_notes !== undefined) updates.manual_setup_notes = body.manual_setup_notes;
        if (body.access_endpoints !== undefined) updates.access_endpoints = body.access_endpoints;
        const pendingSetup =
          service.setup_status === 'awaiting_setup' ||
          service.setup_status === 'awaiting_credentials';
        if (body.ip_address && pendingSetup) {
          updates.setup_status = 'ready';
        }

        const { data: updatedService, error: updErr } = await auth.supabase
          .from('hosting_services')
          .update(updates)
          .eq('id', serviceId)
          .eq('user_id', ownerId)
          .select(CUSTOMER_SERVICE_LIST_SELECT)
          .single();

        if (updErr) {
          console.error('[server-action update] update failed');
          return jsonError('The service was not updated.', 500);
        }
        const payload = {
          ok: true,
          service: customerSafeServiceRow(updatedService as Record<string, unknown>),
          message: 'Dedicated server configuration saved.',
        };
        const leaked = leakOrOk(payload);
        if (leaked) return leaked;
        return NextResponse.json(payload);
      }

      case 'add_dns_record': {
        const type = asText(body.type) || 'A';
        const name = asText(body.name) || '@';
        const value = asText(body.value);
        const ttl = Number(body.ttl) || 3600;
        const prio = body.prio ?? body.priority;
        if (!value) {
          return jsonError('Record value is required', 400);
        }

        const zoneDomain = asText(service.domain) || asText(service.hostname) || 'example.com';
        let syncedPowerDns = false;
        try {
          const pdns = new PowerDNSClient();
          const fullName = name === '@' ? zoneDomain : `${name}.${zoneDomain}`;
          const pdnsRes = await pdns.addRecord(zoneDomain, {
            zoneId: zoneDomain,
            type: type as 'A',
            name: fullName,
            content: value,
            ttl,
            prio: prio ? Number(prio) : undefined,
          });
          if (pdnsRes.success) syncedPowerDns = true;
        } catch (e: unknown) {
          console.warn('[server-action add_dns_record] PowerDNS notice:', e instanceof Error ? e.message : e);
        }

        let { data: zoneRow } = await auth.supabase
          .from('dns_zones')
          .select('id')
          .eq('user_id', ownerId)
          .eq('domain', zoneDomain)
          .maybeSingle();

        if (!zoneRow) {
          const { data: createdZone, error: zoneErr } = await auth.supabase
            .from('dns_zones')
            .insert({ user_id: ownerId, domain: zoneDomain, status: 'active' })
            .select('id')
            .single();
          if (zoneErr) {
            console.error('[server-action dns zone] insert failed');
            return jsonError('The DNS zone was not saved.', 500);
          }
          zoneRow = createdZone;
        }

        const { data: dnsRow, error: dnsErr } = await auth.supabase
          .from('dns_records')
          .insert({
            zone_id: zoneRow.id,
            user_id: ownerId,
            type,
            name,
            value,
            ttl,
            priority: prio ? Number(prio) : null,
          })
          .select('id, zone_id, user_id, type, name, value, ttl, priority, created_at')
          .single();

        if (dnsErr) {
          console.error('[server-action dns] insert failed');
          return jsonError('The DNS record was not saved.', 500);
        }

        return NextResponse.json({
          ok: true,
          record: dnsRow,
          syncedPowerDns,
          message: syncedPowerDns ? 'DNS record saved and synced to VaultDNS.' : 'DNS record saved.',
        });
      }

      case 'list_host_inventory': {
        const domainName = asText(service.domain) || asText(service.hostname);
        const mail = domainName
          ? await auth.supabase
              .from('email_accounts')
              .select('id, domain, local_part, forward_to, storage_quota_mb, storage_used_mb, status, created_at')
              .eq('user_id', ownerId)
              .eq('domain', domainName)
              .order('created_at', { ascending: false })
              .limit(50)
          : { data: [], error: null };
        const certs = await auth.supabase
          .from('certificate_requests')
          .select('id, domain, status, detail, created_at')
          .eq('service_id', service.id)
          .order('created_at', { ascending: false })
          .limit(20);
        let dnsRecords: Array<Record<string, unknown>> = [];
        if (domainName) {
          const { data: zone } = await auth.supabase
            .from('dns_zones')
            .select('id')
            .eq('user_id', ownerId)
            .eq('domain', domainName)
            .maybeSingle();
          if (zone?.id) {
            const listed = await auth.supabase
              .from('dns_records')
              .select('id, type, name, value, ttl, priority, created_at')
              .eq('zone_id', zone.id)
              .order('created_at', { ascending: false })
              .limit(50);
            dnsRecords = (listed.data || []) as Array<Record<string, unknown>>;
          }
        }
        return NextResponse.json({
          ok: true,
          mailboxes: mail.data || [],
          dnsRecords,
          certificates: certs.data || [],
        });
      }

      case 'delete_email_account': {
        const accountId = asText(body.accountId || body.id);
        if (!accountId) return jsonError('accountId required', 400);
        if (!customerMayReceiveCredentials(service, auth.userId, loaded.access)) {
          return jsonError('Credentials for this server have not been delivered yet.', 409);
        }
        const { data: mailbox, error: loadErr } = await auth.supabase
          .from('email_accounts')
          .select('id, user_id, domain, local_part')
          .eq('id', accountId)
          .eq('user_id', ownerId)
          .maybeSingle();
        if (loadErr) return jsonError('The mailbox could not be loaded.', 500);
        if (!mailbox) return jsonError('Mailbox not found', 404);
        const domainName = asText((mailbox as { domain?: string }).domain);
        const localPart = asText((mailbox as { local_part?: string }).local_part);
        if (!domainName || !localPart) return jsonError('The mailbox record is incomplete.', 400);
        const mailAdapterResult = await deleteMailbox(
          domainName,
          localPart,
          asText(service.username) || undefined,
        );
        if (!mailAdapterResult.success) {
          return jsonError(mailAdapterResult.error || 'The mail panel did not remove the mailbox', 502);
        }
        const { error: delErr } = await auth.supabase
          .from('email_accounts')
          .delete()
          .eq('id', accountId)
          .eq('user_id', ownerId);
        if (delErr) return jsonError('The mailbox was not removed.', 500);
        return NextResponse.json({ ok: true, message: 'Mailbox removed from the mail panel and this desk.' });
      }

      case 'delete_dns_record': {
        const recordId = asText(body.recordId);
        if (!recordId) return jsonError('recordId required', 400);

        const { data: existing } = await auth.supabase
          .from('dns_records')
          .select('id, type, name, value, ttl')
          .eq('id', recordId)
          .eq('user_id', ownerId)
          .maybeSingle();

        const zoneDomain = asText(service.domain) || asText(service.hostname);
        if (existing && zoneDomain) {
          try {
            const pdns = new PowerDNSClient();
            const fullName = existing.name === '@' ? zoneDomain : `${existing.name}.${zoneDomain}`;
            await pdns.deleteRecord(zoneDomain, {
              id: recordId,
              zoneId: zoneDomain,
              type: existing.type,
              name: fullName,
              content: existing.value,
              ttl: existing.ttl || 3600,
            });
          } catch {
            // Non-blocking fallback
          }
        }

        await auth.supabase
          .from('dns_records')
          .delete()
          .eq('id', recordId)
          .eq('user_id', ownerId);

        return NextResponse.json({ ok: true, message: 'DNS record deleted.' });
      }

      case 'create_email_account': {
        if (!customerMayReceiveCredentials(service, auth.userId, loaded.access)) {
          return jsonError('Credentials for this server have not been delivered yet.', 409);
        }
        const localPartRaw = asText(body.localPart);
        const password = typeof body.password === 'string' ? body.password : '';
        const quota_mb = Number(body.quota_mb) || 1024;
        const forward_to = asText(body.forward_to);
        if (!localPartRaw) {
          return jsonError('Mailbox address is required', 400);
        }
        const domainName = asText(service.domain) || asText(service.hostname);
        if (!domainName) {
          return jsonError('This server has no domain for a mailbox', 400);
        }
        const cleanLocal = localPartRaw.split('@')[0].trim().toLowerCase();
        const fullEmail = `${cleanLocal}@${domainName}`;

        let passwordHash: string | null = null;
        if (password) {
          const salt = crypto.randomBytes(16).toString('hex');
          passwordHash = `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
        }

        const mailAdapterResult = await provisionMailbox(
          domainName,
          cleanLocal,
          password || undefined,
          forward_to || undefined,
          asText(service.username) || undefined,
        );
        if (!mailAdapterResult.success) {
          return jsonError(mailAdapterResult.error || 'The mail panel did not create the mailbox', 502);
        }

        const { data: mailRow, error: mailErr } = await auth.supabase
          .from('email_accounts')
          .insert({
            user_id: ownerId,
            domain: domainName,
            local_part: cleanLocal,
            password_hash: passwordHash,
            forward_to: forward_to || null,
            storage_quota_mb: quota_mb,
            storage_used_mb: 0,
            status: 'active',
          })
          .select('id, user_id, domain, local_part, forward_to, storage_quota_mb, storage_used_mb, status, created_at')
          .single();

        if (mailErr) {
          console.error('[server-action mailbox] insert failed');
          return jsonError('The mailbox was not saved.', 500);
        }

        const payload = {
          ok: true,
          account: mailboxPublicRow(mailRow as Record<string, unknown>),
          adapterSynced: true,
          message: `Mailbox ${fullEmail} created on the mail panel.`,
        };
        const leaked = leakOrOk(payload);
        if (leaked) return leaked;
        return NextResponse.json(payload);
      }

      case 'request_certificate': {
        const domainName = asText(service.domain) || asText(service.hostname);
        if (!domainName) {
          return jsonError('This server has no domain for a certificate', 400);
        }
        let issued: { success: boolean; error?: string };
        try {
          const ctx = await ProvisioningEngine.getServiceContext(serviceId);
          const config = (ctx.config || {}) as Record<string, unknown>;
          const panelUser = asText(service.username) || asText(config.hestiacp_username) || asText(config.hestiacp_user);
          const { HestiaCPAdapter } = await import('@/lib/provisioning/hestiacp');
          issued = await new HestiaCPAdapter(config).issueCertificate(panelUser, domainName);
        } catch (error: unknown) {
          issued = { success: false, error: publicPanelError(error, 'The panel did not issue a certificate.') };
        }
        const safeDetail = issued.success
          ? null
          : publicPanelError(issued.error, 'The panel did not issue a certificate.');
        const { error: certErr } = await auth.supabase.from('certificate_requests').insert({
          user_id: ownerId,
          service_id: service.id,
          domain: domainName,
          status: issued.success ? 'issued' : 'failed',
          detail: safeDetail,
        });
        if (certErr) {
          console.error('[server-action certificate] request row was not saved');
        }
        if (!issued.success) {
          return jsonError(safeDetail || 'The panel did not issue a certificate.', 502, { status: 'failed' });
        }
        return NextResponse.json({
          ok: true,
          status: 'issued',
          message: `Certificate issued for ${domainName}.`,
        });
      }

      default:
        return jsonError(`Unsupported action: ${action}`, 400);
    }
  } catch (err: unknown) {
    console.error('Action API Error:', err instanceof Error ? err.message : err);
    return jsonError(publicPanelError(err, 'The action could not be completed.'), 500);
  }
}

const handlers = withDeskEvents('desk.email-service', withDeskEvents('desk.email-routing', withDeskEvents('desk.services', { GET: deskGet, POST: deskPost })));
export const GET = handlers.GET;
export const POST = handlers.POST;
