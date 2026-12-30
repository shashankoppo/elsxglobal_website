import crypto from 'crypto';
import type { ProvisioningAdapter } from './index';
import {
  createComputeVps,
  mutateComputeVps,
  probeComputeAgent,
} from '@/lib/infra/computeAgent';

function publicHost(): string {
  const explicit = String(process.env.COMPUTE_PUBLIC_HOST || '').trim();
  if (explicit) return explicit;
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').hostname;
  } catch {
    return 'www.elsxglobal.com';
  }
}

export class LocalComputeAdapter implements ProvisioningAdapter {
  id = 'local-compute';
  name = 'Local Docker compute';

  async createService(serviceId: string, params: Record<string, unknown>) {
    const health = await probeComputeAgent();
    if (!health.ok) {
      return { success: false, error: health.detail };
    }
    try {
      const created = await createComputeVps({
        serviceId,
        hostname: String(params.hostname || `vps-${serviceId.slice(0, 8)}`),
        vcpu: Number(params.vcpu) || 1,
        ramMb: Number(params.memory) || 1024,
        diskGb: Number(params.disk) || 20,
        sshKey: typeof params.ssh_key === 'string' ? params.ssh_key : undefined,
      });
      return {
        success: true,
        data: {
          server_id: created.id,
          hostname: created.name,
          ip: created.host || publicHost(),
          ssh_port: created.sshPort,
          username: created.username,
          password: created.password,
        },
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Local compute create failed.' };
    }
  }

  async suspendService(serviceId: string) {
    try {
      await mutateComputeVps(serviceId, 'stop');
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Stop failed.' };
    }
  }

  async terminateService(serviceId: string) {
    try {
      await mutateComputeVps(serviceId, 'delete');
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Delete failed.' };
    }
  }

  async startService(serviceId: string) {
    try {
      await mutateComputeVps(serviceId, 'start');
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Start failed.' };
    }
  }

  async restartService(serviceId: string) {
    try {
      await mutateComputeVps(serviceId, 'restart');
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Restart failed.' };
    }
  }
}

export function mintComputePassword(): string {
  return crypto.randomBytes(12).toString('base64url');
}
