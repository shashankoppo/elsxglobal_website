import { ProvisioningAdapter } from './index';
import crypto from 'crypto';
import { CONTACT } from '@/lib/contact';

export class PterodactylAdapter implements ProvisioningAdapter {
  id = 'pterodactyl';
  name = 'Pterodactyl Panel';
  private config: Record<string, unknown>;

  constructor(config: Record<string, unknown>) {
    this.config = config || {};
  }

  private requireConfig(): { url: string; key: string } {
    const url = String(this.config.pterodactyl_url || '').replace(/\/+$/, '');
    const key = String(this.config.pterodactyl_api_key || '');
    if (!url || !key) {
      throw new Error('Pterodactyl configuration missing (url or api_key)');
    }
    return { url, key };
  }

  private async fetchPanel(
    endpoint: string,
    method: string,
    body?: Record<string, unknown>
  ): Promise<Response> {
    const { url, key } = this.requireConfig();
    return fetch(`${url}/api/application${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(45_000),
    });
  }

  async healthCheck(): Promise<{ ok: boolean; detail: string }> {
    try {
      const res = await this.fetchPanel('/nodes', 'GET');
      return { ok: res.ok, detail: `HTTP ${res.status}` };
    } catch (e: unknown) {
      return { ok: false, detail: e instanceof Error ? e.message : 'unreachable' };
    }
  }

  private async resolveAllocationId(): Promise<number> {
    const configured = Number(this.config.pterodactyl_allocation_id || 0);
    if (configured > 0) return configured;

    const nodesRes = await this.fetchPanel('/nodes?include=allocations', 'GET');
    if (!nodesRes.ok) throw new Error('Failed to list Pterodactyl nodes');
    const nodesJson = (await nodesRes.json()) as {
      data?: Array<{
        attributes?: { id?: number };
        relationships?: {
          allocations?: { data?: Array<{ attributes?: { id?: number; assigned?: boolean } }> };
        };
      }>;
    };

    for (const node of nodesJson.data || []) {
      const allocs = node.relationships?.allocations?.data || [];
      for (const a of allocs) {
        if (a.attributes && !a.attributes.assigned && a.attributes.id) {
          return a.attributes.id;
        }
      }
    }

    throw new Error('No free Pterodactyl allocation — configure pterodactyl_allocation_id');
  }

  async createService(
    orderId: string,
    params: Record<string, unknown>
  ): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
    try {
      this.requireConfig();
      const username = `u${orderId.replace(/-/g, '').slice(0, 8)}`;
      const password = crypto.randomBytes(16).toString('hex');
      const email = String(params.email || CONTACT.email.general);

      const userRes = await this.fetchPanel('/users', 'POST', {
        email,
        username,
        first_name: 'VaultHost',
        last_name: 'Client',
        password,
      });

      let pteroUserId = Number(this.config.pterodactyl_default_user_id || 0);
      if (userRes.ok) {
        const userData = (await userRes.json()) as { attributes?: { id?: number } };
        pteroUserId = Number(userData.attributes?.id || pteroUserId);
      } else if (!pteroUserId) {
        // User may already exist — try external lookup by email is panel-version specific; fail closed
        const errText = await userRes.text();
        if (!/already|taken|exists/i.test(errText)) {
          throw new Error('Failed to create Pterodactyl user');
        }
      }

      if (!pteroUserId) {
        throw new Error('Pterodactyl user id unresolved');
      }

      const allocation = await this.resolveAllocationId();
      const egg = Number(this.config.pterodactyl_egg_id || params.egg || 1);
      const dockerImage = String(
        this.config.pterodactyl_docker_image ||
          params.docker_image ||
          'ghcr.io/pterodactyl/yolks:java_17'
      );
      const memory = Number(params.memory || 2048);
      const disk = Number(params.disk || 20000);
      const cpu = Number(params.vcpu || params.cpu || 100);

      const serverRes = await this.fetchPanel('/servers', 'POST', {
        name: String(params.hostname || params.plan_name || `vh-${orderId.slice(0, 8)}`).slice(0, 64),
        user: pteroUserId,
        egg,
        docker_image: dockerImage,
        startup: String(
          this.config.pterodactyl_startup ||
            'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar server.jar'
        ),
        environment: {
          SERVER_MEMORY: memory,
          ...(typeof params.environment === 'object' && params.environment
            ? (params.environment as Record<string, unknown>)
            : {}),
        },
        limits: {
          memory,
          swap: 0,
          disk,
          io: 500,
          cpu: cpu <= 16 ? cpu * 100 : cpu,
        },
        feature_limits: {
          databases: Number(this.config.pterodactyl_databases || 1),
          backups: Number(this.config.pterodactyl_backups || 1),
        },
        allocation: { default: allocation },
      });

      if (!serverRes.ok) {
        throw new Error('Pterodactyl server create failed');
      }
      const serverData = (await serverRes.json()) as {
        attributes?: { id?: number; identifier?: string; uuid?: string };
      };
      const { url } = this.requireConfig();
      const serverId = String(serverData.attributes?.id || '');
      const identifier = serverData.attributes?.identifier || serverId;

      return {
        success: true,
        data: {
          server_id: serverId,
          controlPanelUrl: `${url}/server/${identifier}`,
          webConsoleUrl: `${url}/server/${identifier}`,
          username,
          password,
        },
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Pterodactyl provisioning failed',
      };
    }
  }

  async suspendService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await this.fetchPanel(`/servers/${serviceId}/suspend`, 'POST');
      if (!res.ok) throw new Error('suspend failed');
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'suspend failed' };
    }
  }

  async startService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await this.fetchPanel(`/servers/${serviceId}/unsuspend`, 'POST');
      if (!res.ok) throw new Error('unsuspend failed');
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'unsuspend failed' };
    }
  }

  async terminateService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await this.fetchPanel(`/servers/${serviceId}/force`, 'DELETE');
      if (!res.ok) {
        const soft = await this.fetchPanel(`/servers/${serviceId}`, 'DELETE');
        if (!soft.ok) throw new Error('terminate failed');
      }
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'terminate failed' };
    }
  }

  async restartService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    return this.startService(serviceId);
  }

  async snapshotService(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'Pterodactyl snapshots require Wings backup API — not wired in this adapter' };
  }

  async getMetrics(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'Pterodactyl live metrics use the client API — not wired in application adapter' };
  }
}
