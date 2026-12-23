/**
 * Admin service power / snapshot / status.
 * Manual hosts update the stored record and say so.
 * Hosts with an external id call the provisioning adapter and fail if it fails.
 */

import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';

export type ServiceCommand = 'start' | 'stop' | 'restart' | 'snapshot' | 'suspend' | 'terminate';

export type ServiceCommandResult = {
  ok: boolean;
  status: number;
  command: ServiceCommand;
  applied: 'hypervisor' | 'record' | 'none';
  serviceStatus?: string;
  snapshot?: string;
  message: string;
  error?: string;
};

type ServiceRow = {
  id: string;
  user_id?: string | null;
  status?: string | null;
  external_id?: string | null;
  provisioning_mode?: string | null;
};

const PENDING = new Set(['pending_provisioning', 'provisioning', 'pending']);

function isManual(service: ServiceRow): boolean {
  const mode = String(service.provisioning_mode || '').toLowerCase();
  if (mode === 'manual') return true;
  return !String(service.external_id || '').trim();
}

async function recordSnapshot(
  supabaseAdmin: { from: (table: string) => any },
  service: ServiceRow,
  name: string,
  status: 'completed' | 'requested'
): Promise<boolean> {
  const { error } = await supabaseAdmin.from('backup_snapshots').insert({
    service_id: service.id,
    user_id: service.user_id,
    backup_type: 'snapshot',
    status,
    storage_url: name,
    created_at: new Date().toISOString(),
  });
  return !error;
}

export async function runAdminServiceCommand(
  supabaseAdmin: { from: (table: string) => any },
  input: { serviceId: string; command: string; snapshotName?: string }
): Promise<ServiceCommandResult> {
  const command = String(input.command || '').toLowerCase() as ServiceCommand;
  const allowed: ServiceCommand[] = ['start', 'stop', 'restart', 'snapshot', 'suspend', 'terminate'];
  if (!allowed.includes(command)) {
    return {
      ok: false,
      status: 400,
      command: 'start',
      applied: 'none',
      message: 'Unknown command',
      error: 'command must be start, stop, restart, snapshot, suspend, or terminate',
    };
  }

  const { data: service, error } = await supabaseAdmin
    .from('hosting_services')
    .select('id, user_id, status, external_id, provisioning_mode')
    .eq('id', input.serviceId)
    .maybeSingle();

  if (error || !service) {
    return {
      ok: false,
      status: 404,
      command,
      applied: 'none',
      message: 'Service not found',
      error: 'Service not found',
    };
  }

  const row = service as ServiceRow;
  const current = String(row.status || '').toLowerCase();
  if (PENDING.has(current) && command !== 'terminate') {
    return {
      ok: false,
      status: 409,
      command,
      applied: 'none',
      message: 'This service is still pending provisioning. Deliver credentials or trigger provision first.',
      error: 'This service is still pending provisioning. Deliver credentials or trigger provision first.',
    };
  }

  const now = new Date().toISOString();
  const snap = input.snapshotName || `admin_snap_${Date.now()}`;

  if (!isManual(row)) {
    try {
      if (command === 'start' || command === 'restart') {
        await ProvisioningEngine.restartService(row.id);
      } else if (command === 'stop' || command === 'suspend') {
        await ProvisioningEngine.suspendService(row.id);
      } else if (command === 'terminate') {
        await ProvisioningEngine.terminateService(row.id);
      } else if (command === 'snapshot') {
        const result = await ProvisioningEngine.snapshotService(row.id, snap);
        return {
          ok: true,
          status: 200,
          command,
          applied: 'hypervisor',
          snapshot: snap,
          serviceStatus: current,
          message:
            result.status === 'completed'
              ? `Snapshot ${snap} created on the host.`
              : `Snapshot ${snap} requested.`,
        };
      }
      const nextStatus =
        command === 'suspend' || command === 'stop'
          ? 'stopped'
          : command === 'terminate'
            ? 'terminated'
            : 'active';
      return {
        ok: true,
        status: 200,
        command,
        applied: 'hypervisor',
        serviceStatus: nextStatus,
        message: `Host accepted ${command}.`,
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Host command failed';
      return {
        ok: false,
        status: 502,
        command,
        applied: 'none',
        message: detail,
        error: `Host command failed: ${detail}`,
      };
    }
  }

  // Manual fulfillment: mutate the stored record and say the machine was not contacted.
  if (command === 'snapshot') {
    const saved = await recordSnapshot(supabaseAdmin, row, snap, 'requested');
    if (!saved) {
      return {
        ok: false,
        status: 500,
        command,
        applied: 'none',
        message: 'Snapshot record could not be saved.',
        error: 'Snapshot record could not be saved.',
      };
    }
    return {
      ok: true,
      status: 200,
      command,
      applied: 'record',
      snapshot: snap,
      serviceStatus: current,
      message: `Snapshot ${snap} recorded. This instance is on manual fulfillment, so no hypervisor snapshot ran.`,
    };
  }

  const nextStatus =
    command === 'start' || command === 'restart'
      ? 'active'
      : command === 'terminate'
        ? 'terminated'
        : 'suspended';

  const { error: updErr } = await supabaseAdmin
    .from('hosting_services')
    .update({ status: nextStatus, updated_at: now })
    .eq('id', row.id);

  if (updErr) {
    return {
      ok: false,
      status: 500,
      command,
      applied: 'none',
      message: 'Could not update the service record.',
      error: 'Could not update the service record.',
    };
  }

  return {
    ok: true,
    status: 200,
    command,
    applied: 'record',
    serviceStatus: nextStatus,
    message: `Record set to ${nextStatus}. This instance is on manual fulfillment, so the machine was not contacted.`,
  };
}
