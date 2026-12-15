import { ProvisioningAdapter } from './index';
import crypto from 'crypto';
import { CONTACT } from '@/lib/contact';

export class HestiaCPAdapter implements ProvisioningAdapter {
  id = 'hestiacp';
  name = 'HestiaCP';
  private config: Record<string, unknown>;

  constructor(config: Record<string, unknown>) {
    this.config = config || {};
  }

  private requireConfig(): { url: string; user: string; password: string } {
    const url = String(this.config.hestiacp_url || '').replace(/\/+$/, '');
    const user = String(this.config.hestiacp_username || this.config.hestiacp_user || '');
    const password = String(this.config.hestiacp_password || this.config.hestiacp_access_key || '');
    if (!url || !user || !password) {
      throw new Error('HestiaCP configuration is missing (url, username, or password)');
    }
    return { url, user, password };
  }

  private async executeCommand(cmd: string, args: string[]): Promise<{ success: true } | never> {
    const { url, user, password } = this.requireConfig();

    const formData = new URLSearchParams();
    // Prefer access-key hash when provided; else user:password (Hestia API)
    const hash = String(this.config.hestiacp_access_key || `${user}:${password}`);
    formData.append('hash', hash);
    formData.append('returncode', 'yes');
    formData.append('cmd', cmd);
    args.forEach((arg, i) => formData.append(`arg${i + 1}`, arg));

    const res = await fetch(`${url}/api/`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(30_000),
    });

    const text = await res.text();
    const trimmed = text.trim();
    if (trimmed === '0' || trimmed === '') {
      return { success: true };
    }
    throw new Error(trimmed.slice(0, 300) || `HestiaCP command ${cmd} failed`);
  }

  async createMailbox(
    panelUser: string,
    domain: string,
    localPart: string,
    password?: string,
    forwardTo?: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!panelUser || !domain || !localPart) {
      return { success: false, error: 'HestiaCP needs the panel user, domain, and mailbox name' };
    }
    if (!password && !forwardTo) {
      return { success: false, error: 'A mailbox password or forward address is required' };
    }
    try {
      try {
        await this.executeCommand('v-add-mail-domain', [panelUser, domain]);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : '';
        if (!/exist/i.test(message)) throw error;
      }
      if (password) {
        await this.executeCommand('v-add-mail-account', [panelUser, domain, localPart, password]);
      }
      if (forwardTo) {
        await this.executeCommand('v-add-mail-account-forward', [panelUser, domain, localPart, forwardTo]);
      }
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'HestiaCP did not create the mailbox' };
    }
  }

  async issueCertificate(panelUser: string, domain: string): Promise<{ success: boolean; error?: string }> {
    if (!panelUser || !domain) {
      return { success: false, error: 'HestiaCP needs the panel user and domain' };
    }
    try {
      await this.executeCommand('v-add-letsencrypt-domain', [panelUser, domain]);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'HestiaCP did not issue a certificate' };
    }
  }

  async deleteMailbox(panelUser: string, domain: string, localPart: string): Promise<{ success: boolean; error?: string }> {
    try {
      await this.executeCommand('v-delete-mail-account', [panelUser, domain, localPart]);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'HestiaCP did not delete the mailbox' };
    }
  }

  async healthCheck(): Promise<{ ok: boolean; detail: string }> {
    try {
      const { url } = this.requireConfig();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${url}/`, { method: 'GET', signal: controller.signal });
      clearTimeout(timer);
      return { ok: res.status > 0, detail: `HTTP ${res.status}` };
    } catch (e: unknown) {
      return { ok: false, detail: e instanceof Error ? e.message : 'unreachable' };
    }
  }

  async createService(
    orderId: string,
    params: Record<string, unknown>
  ): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
    try {
      const username = `u${orderId.replace(/-/g, '').slice(0, 10)}`;
      const password = crypto.randomBytes(16).toString('hex');
      const pkg = String(this.config.hestiacp_package || params.package || 'default');
      const email = String(params.email || CONTACT.email.general);
      const domain = params.domain ? String(params.domain) : '';

      await this.executeCommand('v-add-user', [
        username,
        password,
        email,
        pkg,
        'VaultHost',
        'Client',
      ]);

      if (domain) {
        await this.executeCommand('v-add-web-domain', [username, domain]);
      }

      const { url } = this.requireConfig();
      return {
        success: true,
        data: {
          server_id: username,
          controlPanelUrl: url,
          username,
          password,
          hostname: domain || username,
        },
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'HestiaCP provisioning failed',
      };
    }
  }

  async suspendService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await this.executeCommand('v-suspend-user', [serviceId]);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'suspend failed' };
    }
  }

  async startService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await this.executeCommand('v-unsuspend-user', [serviceId]);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'unsuspend failed' };
    }
  }

  async terminateService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await this.executeCommand('v-delete-user', [serviceId]);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'terminate failed' };
    }
  }

  async restartService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    // Hestia has no VM reboot — unsuspend is the recovery path
    return this.startService(serviceId);
  }

  async snapshotService(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'HestiaCP does not support VM snapshots via this adapter' };
  }

  async getMetrics(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'HestiaCP metrics are panel-side only — use Proxmox for live VM metrics' };
  }
}
