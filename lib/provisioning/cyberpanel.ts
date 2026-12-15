import { ProvisioningAdapter } from './index';
import crypto from 'crypto';
import { CONTACT } from '@/lib/contact';

export class CyberPanelAdapter implements ProvisioningAdapter {
  id = 'cyberpanel';
  name = 'CyberPanel';
  private config: Record<string, unknown>;

  constructor(config: Record<string, unknown>) {
    this.config = config || {};
  }

  private requireConfig(): { url: string; adminUser: string; adminPass: string } {
    const url = String(this.config.cyberpanel_url || '').replace(/\/+$/, '');
    const adminUser = String(this.config.cyberpanel_admin_user || '');
    const adminPass = String(this.config.cyberpanel_admin_pass || '');
    if (!url || !adminUser || !adminPass) {
      throw new Error('CyberPanel configuration is missing (url, admin_user, or admin_pass)');
    }
    return { url, adminUser, adminPass };
  }

  private async api(
    path: string,
    body: Record<string, unknown>
  ): Promise<{ status: number; error_message?: string; [k: string]: unknown }> {
    const { url, adminUser, adminPass } = this.requireConfig();
    const res = await fetch(`${url}${path.startsWith('/') ? path : `/${path}`}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminUser,
        adminPass,
        ...body,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: number;
      error_message?: string;
    };
    return { status: data.status ?? (res.ok ? 1 : 0), ...data };
  }

  async healthCheck(): Promise<{ ok: boolean; detail: string }> {
    try {
      const { url } = this.requireConfig();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${url}/`, { method: 'GET', signal: controller.signal });
      clearTimeout(timer);
      return { ok: true, detail: `HTTP ${res.status}` };
    } catch (e: unknown) {
      return { ok: false, detail: e instanceof Error ? e.message : 'unreachable' };
    }
  }

  async createService(
    orderId: string,
    params: Record<string, unknown>
  ): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
    try {
      const domain = String(params.domain || params.hostname || '').trim();
      if (!domain) {
        return { success: false, error: 'CyberPanel requires a domain' };
      }

      const ownerEmail = String(params.email || CONTACT.email.general);
      const websitePassword = crypto.randomBytes(12).toString('hex');

      const data = await this.api('/api/createWebsite', {
        domainName: domain,
        ownerEmail,
        package: String(this.config.cyberpanel_package || params.package || 'Default'),
        phpSelection: String(this.config.cyberpanel_php || 'PHP 8.1'),
        websiteOwner: `u${orderId.replace(/-/g, '').slice(0, 8)}`,
        ownerPassword: websitePassword,
      });

      if (data.status === 1) {
        const { url } = this.requireConfig();
        return {
          success: true,
          data: {
            server_id: domain,
            controlPanelUrl: url,
            username: domain,
            password: websitePassword,
            hostname: domain,
          },
        };
      }
      return {
        success: false,
        error: data.error_message || 'Failed to create website',
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'CyberPanel provisioning failed',
      };
    }
  }

  async createMailbox(domain: string, localPart: string, password?: string): Promise<{ success: boolean; error?: string }> {
    if (!domain || !localPart || !password) {
      return { success: false, error: 'CyberPanel needs a domain, mailbox name, and password' };
    }
    try {
      const data = await this.api('/api/submitEmailCreation', {
        domain,
        username: localPart,
        password,
      });
      if (data.status === 1) return { success: true };
      return { success: false, error: data.error_message || 'CyberPanel did not create the mailbox' };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'CyberPanel did not create the mailbox' };
    }
  }

  async deleteMailbox(domain: string, localPart: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.api('/api/submitEmailDeletion', { domain, username: localPart });
      if (data.status === 1) return { success: true };
      return { success: false, error: data.error_message || 'CyberPanel did not delete the mailbox' };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'CyberPanel did not delete the mailbox' };
    }
  }

  async suspendService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.api('/api/suspendWebsite', { domainName: serviceId });
      if (data.status === 1) return { success: true };
      return { success: false, error: data.error_message || 'Failed to suspend website' };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'suspend failed' };
    }
  }

  async startService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.api('/api/unsuspendWebsite', { domainName: serviceId });
      if (data.status === 1) return { success: true };
      return { success: false, error: data.error_message || 'Failed to unsuspend website' };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'unsuspend failed' };
    }
  }

  async terminateService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.api('/api/deleteWebsite', { domainName: serviceId });
      if (data.status === 1) return { success: true };
      return { success: false, error: data.error_message || 'Failed to delete website' };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'terminate failed' };
    }
  }

  async restartService(serviceId: string): Promise<{ success: boolean; error?: string }> {
    return this.startService(serviceId);
  }

  async snapshotService(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'CyberPanel does not expose VM snapshots through this adapter' };
  }

  async getMetrics(): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'CyberPanel metrics are not exposed through this adapter' };
  }
}
