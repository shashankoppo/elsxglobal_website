import { createClient } from '@/lib/supabase/resilientClient';
import crypto from 'crypto';
import { ProvisioningAdapter } from './index';
import { PterodactylAdapter } from './pterodactyl';
import { ProxmoxAdapter } from './proxmox';
import { HestiaCPAdapter } from './hestiacp';
import { CyberPanelAdapter } from './cyberpanel';
import { LocalComputeAdapter } from './localCompute';
import { resolvePlan } from '@/lib/data/all-plans';
import { CONTACT } from '@/lib/contact';
import {
  ENGINE_METRICS_CONTEXT_SELECT,
  ENGINE_SERVICE_CONTEXT_JOIN,
} from '@/lib/provisioning/metricsSelect';

export interface ServiceMetrics {
  cpuPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  networkInMbps: number;
  networkOutMbps: number;
  uptime: number; // seconds
  status: string;
}

export interface InfrastructureNode {
  id: string;
  hostname: string;
  provider_type: string;
  name?: string;
  status?: string;
}

export interface MetricsResult {
  cpu: number;
  ram: number;
  disk: number;
  network: { in: number; out: number };
  uptime?: number;
}

export class ProvisioningEngine {
  /**
   * Factory: returns the right adapter based on tier/panel
   */
  static getAdapter(tier: string, panel?: string, config?: any): ProvisioningAdapter {
    const safeConfig = config || {};
    const adapters: Record<string, ProvisioningAdapter> = {
      pterodactyl: new PterodactylAdapter(safeConfig),
      proxmox: new ProxmoxAdapter(safeConfig),
      hestiacp: new HestiaCPAdapter(safeConfig),
      cyberpanel: new CyberPanelAdapter(safeConfig),
      'local-compute': new LocalComputeAdapter(),
      local: new LocalComputeAdapter(),
      docker: new LocalComputeAdapter(),
    };

    if (panel && adapters[panel.toLowerCase()]) {
      return adapters[panel.toLowerCase()];
    }

    const normalizedTier = (tier || '').toLowerCase().trim();
    if (normalizedTier === 'vps' || normalizedTier === 'dedicated' || normalizedTier === 'cloud') {
      const vpsAdapterId = String(safeConfig.default_vps_adapter || process.env.DEFAULT_VPS_ADAPTER || 'proxmox').toLowerCase();
      return adapters[vpsAdapterId] || adapters.proxmox;
    }
    if (normalizedTier === 'game') {
      const gameAdapterId = safeConfig.default_game_adapter || 'pterodactyl';
      return adapters[gameAdapterId] || adapters.pterodactyl;
    }

    const sharedAdapterId = safeConfig.default_shared_adapter || 'hestiacp';
    return adapters[sharedAdapterId] || adapters.hestiacp;
  }

  /** When a service has no adapter yet, use a healthy infrastructure node. */
  private static async resolvePanelFromNodes(
    supabaseAdmin: { from: (relation: string) => any },
    config: Record<string, unknown>,
  ): Promise<string | undefined> {
    try {
      const { pickProvisionNode } = await import('@/lib/provisioning/nodeSelect');
      const listed = await supabaseAdmin
        .from('infrastructure_nodes')
        .select('id, provider_type, status, hostname');
      const rows = Array.isArray(listed?.data) ? listed.data : [];
      const picked = pickProvisionNode(
        rows,
        String(config.default_vps_adapter || process.env.DEFAULT_VPS_ADAPTER || ''),
      );
      const provider = String(picked?.provider_type || '').trim();
      return provider || undefined;
    } catch {
      return undefined;
    }
  }

  /** One service-role client for engine work. Metrics never attach this client to JSON. */
  private static engineAdminClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Supabase server configuration error (missing URL or SERVICE_ROLE_KEY)');
    }

    return createClient(supabaseUrl, supabaseServiceKey);
  }

  /**
   * Helper: Retrieve database client, service record, configuration, and resolved adapter
   */
  public static async getServiceContext(serviceId: string) {
    const supabaseAdmin = ProvisioningEngine.engineAdminClient();

    const { data: service, error } = await supabaseAdmin
      .from('hosting_services')
      .select(ENGINE_SERVICE_CONTEXT_JOIN)
      .eq('id', serviceId)
      .single();

    if (error || !service) {
      throw new Error(`Service not found: ${serviceId}`);
    }

    const { data: settings } = await supabaseAdmin
      .from('provisioning_settings')
      .select('*')
      .eq('id', 1)
      .single();

    const config = settings || {};

    const joinedOrders = service.hosting_orders as
      | Record<string, unknown>
      | Record<string, unknown>[]
      | null
      | undefined;
    const order: any = (Array.isArray(joinedOrders) ? joinedOrders[0] : joinedOrders) || null;

    let orderNotes: any = {};
    if (order?.notes) {
      try {
        orderNotes = typeof order.notes === 'string' ? JSON.parse(order.notes) : order.notes;
      } catch (e) {
        console.error('Failed to parse order notes:', e);
      }
    }

    const tier = service.tier || order?.plan_tier || 'vps';
    let requestedPanel = service.adapter || orderNotes.panel_selection;
    if (!requestedPanel) {
      requestedPanel = await ProvisioningEngine.resolvePanelFromNodes(supabaseAdmin, config);
    }
    const adapter = ProvisioningEngine.getAdapter(String(tier), requestedPanel, config);

    return {
      supabaseAdmin,
      service,
      order,
      orderNotes,
      config,
      adapter,
      externalId: service.external_id || serviceId,
    };
  }

  /**
   * Resolve CPU / RAM (GB) / Disk (GB) from orderNotes custom sliders or plan specs
   */
  static async resolveServiceSpecs(
    supabaseAdmin: any,
    planId: string | null | undefined,
    orderNotes: any,
    existingSpecs?: any
  ): Promise<{ vcpu: number; ramGb: number; diskGb: number }> {
    const parseNum = (val: unknown, fallback: number): number => {
      if (typeof val === 'number' && !isNaN(val) && val > 0) return val;
      if (typeof val === 'string') {
        const m = val.match(/[\d.]+/);
        if (m) {
          const n = parseFloat(m[0]);
          if (/tb/i.test(val)) return Math.round(n * 1000);
          return Math.round(n);
        }
      }
      return fallback;
    };

    if (orderNotes?.custom_vcpu || orderNotes?.custom_ram || orderNotes?.custom_storage) {
      return {
        vcpu: Number(orderNotes.custom_vcpu) || 2,
        ramGb: Number(orderNotes.custom_ram) || 4,
        diskGb: Number(orderNotes.custom_storage) || 40,
      };
    }

    if (existingSpecs?.vcpu && existingSpecs?.ram_gb && existingSpecs?.disk_gb) {
      return {
        vcpu: Number(existingSpecs.vcpu),
        ramGb: Number(existingSpecs.ram_gb),
        diskGb: Number(existingSpecs.disk_gb),
      };
    }

    if (planId) {
      const { data: dbPlan } = await supabaseAdmin
        .from('hosting_plans')
        .select('cpu, ram, storage')
        .eq('id', planId)
        .maybeSingle();

      let resolved: ReturnType<typeof resolvePlan> | null = dbPlan;
      if (!resolved) {
        try {
          resolved = resolvePlan(planId);
        } catch {
          resolved = null;
        }
      }
      if (resolved) {
        return {
          vcpu: parseNum((resolved as any).cpu, 2),
          ramGb: parseNum((resolved as any).ram, 4),
          diskGb: parseNum((resolved as any).storage, 40),
        };
      }
    }

    return { vcpu: 2, ramGb: 4, diskGb: 40 };
  }

  /**
   * Full provisioning lifecycle for a service
   */
  static async provisionService(serviceId: string): Promise<void> {
    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin, service, order, orderNotes, adapter, config } = ctx;

    if (!order) {
      throw new Error(`Order details missing for service: ${serviceId}`);
    }

    console.log(`[ProvisioningEngine] Starting provisioning for service ${serviceId} using ${adapter.name}...`);

    const specs = await ProvisioningEngine.resolveServiceSpecs(
      supabaseAdmin,
      order.plan_id,
      orderNotes,
      service.specs_json
    );
    const memory = specs.ramGb * 1024;
    const disk = specs.diskGb * 1000;
    const vcpu = specs.vcpu;

    const hostname =
      orderNotes.hostname ||
      service.hostname ||
      service.domain ||
      order.domain ||
      `srv-${serviceId.slice(0, 8)}.elsxglobal.com`;

    const sshKey = orderNotes.ssh_public_key || service.ssh_public_key || undefined;
    const osTemplate = orderNotes.os_selection || order.os_selection || service.os_template || 'ubuntu-22.04';
    const { checkoutHelperSlug } = await import('@/lib/deploy/one-click');
    const helperSlug = checkoutHelperSlug(String(orderNotes.one_click_app || service.specs_json?.one_click_app || ''));
    if (helperSlug) {
      const { runHelperContainer } = await import('@/lib/deploy/run-helper');
      const helper = await runHelperContainer({
        slug: helperSlug,
        hostname: String(hostname).split('.')[0] || helperSlug,
        cpu: vcpu,
        ramMb: memory,
        diskGb: specs.diskGb,
        config,
      });
      if (!helper.ok) {
        await supabaseAdmin.from('hosting_services').update({
          status: 'pending_provisioning',
          setup_status: 'awaiting_credentials',
          provisioning_mode: 'manual',
          specs_json: {
            ...(typeof service.specs_json === 'object' && service.specs_json ? service.specs_json : {}),
            one_click_app: helperSlug,
            one_click: { appId: helperSlug, state: 'queued', output: helper.output.slice(0, 500) },
          },
          updated_at: new Date().toISOString(),
        }).eq('id', serviceId);
        throw new Error(helper.output || 'Helper container create did not finish');
      }
      await supabaseAdmin.from('hosting_services').update({
        status: 'active',
        setup_status: 'ready',
        external_id: helper.ctid || serviceId,
        adapter: 'proxmox',
        provisioning_mode: 'automated',
        hostname,
        os_template: osTemplate,
        specs_json: {
          vcpu,
          ram_gb: specs.ramGb,
          disk_gb: specs.diskGb,
          one_click_app: helperSlug,
          one_click: { appId: helperSlug, state: 'installed', ctid: helper.ctid },
        },
        updated_at: new Date().toISOString(),
      }).eq('id', serviceId);
      await supabaseAdmin.from('hosting_orders').update({
        status: 'active',
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);
      return;
    }

    const result = await adapter.createService(serviceId, {
      memory,
      disk,
      vcpu,
      os: osTemplate,
      email: orderNotes.user_email || CONTACT.email.general,
      domain: service.domain || order.domain,
      hostname,
      ssh_key: sshKey,
      plan_name: service.plan_name,
    });

    if (result.success) {
      const addonIds: string[] = Array.isArray(orderNotes.addons)
        ? orderNotes.addons.map((id: unknown) => String(id))
        : [];
      const staticIp = addonIds.some((id: string) => /static|dedicated-ip|dedicated_ip/i.test(id));
      const ipAddress = staticIp ? (result.data?.ip || service.ip_address || null) : null;
      const sshPort = result.data?.ssh_port || service.ssh_port || 22;
      const username = result.data?.username || service.username || (adapter.id === 'proxmox' ? 'vaultuser' : 'root');
      const password = result.data?.password || null;
      const webConsoleUrl = result.data?.webConsoleUrl || result.data?.controlPanelUrl || service.web_console_url || null;
      const controlPanelUrl = result.data?.controlPanelUrl || service.control_panel_url || null;

      const accessEndpoints = {
        ...(typeof service.access_endpoints === 'object' && service.access_endpoints ? service.access_endpoints : {}),
        ssh: ipAddress ? `ssh ${username}@${ipAddress} -p ${sshPort}` : null,
        web_console: webConsoleUrl,
        control_panel: controlPanelUrl,
      };

      await supabaseAdmin.from('hosting_services').update({
        status: 'active',
        setup_status: 'ready',
        external_id: result.data?.server_id || serviceId,
        adapter: adapter.id,
        provisioning_mode: 'automated',
        control_panel_url: controlPanelUrl,
        web_console_url: webConsoleUrl,
        ip_address: ipAddress,
        hostname: result.data?.hostname || hostname,
        os_template: osTemplate,
        ssh_port: sshPort,
        ssh_public_key: sshKey || null,
        username,
        ...(password ? { password } : {}),
        specs_json: {
          vcpu,
          ram_gb: specs.ramGb,
          disk_gb: specs.diskGb,
          static_ip: staticIp,
          connectivity_ip: staticIp ? null : (result.data?.ip || null),
          ...(orderNotes.one_click_app || service.specs_json?.one_click_app
            ? { one_click_app: String(orderNotes.one_click_app || service.specs_json?.one_click_app) }
            : {}),
        },
        access_endpoints: accessEndpoints,
        updated_at: new Date().toISOString(),
      }).eq('id', serviceId);

      await supabaseAdmin.from('hosting_orders').update({
        status: 'active',
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);

      console.log(`[ProvisioningEngine] ✅ Service ${serviceId} provisioned successfully via ${adapter.name}.`);
      const { mailProvisioningComplete } = await import('@/lib/mail/provisioningComplete');
      void mailProvisioningComplete({
        to: order.user_email || orderNotes.user_email || null,
        userId: service.user_id || order.user_id || null,
        serviceId,
        orderId: order.id,
        planName: service.plan_name || order.plan_name,
        hostname: result.data?.hostname || hostname,
        ipAddress,
        username,
        sshPort,
        webConsoleUrl,
        controlPanelUrl,
      });
    } else {
      console.error(`[ProvisioningEngine] ❌ Provisioning failed for service ${serviceId}: ${result.error}`);

      await supabaseAdmin.from('hosting_services').update({
        status: 'failed',
        setup_status: 'failed',
        updated_at: new Date().toISOString(),
      }).eq('id', serviceId);

      await supabaseAdmin.from('hosting_orders').update({
        status: 'provisioning_failed',
        notes: typeof order.notes === 'string'
          ? order.notes + `\n\nPROVISIONING ERROR: ${result.error}`
          : JSON.stringify({ ...orderNotes, error: result.error }),
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);

      throw new Error(result.error || 'Provisioning failed');
    }
  }

  /**
   * Suspend / stop service
   */
  static async suspendService(serviceId: string): Promise<void> {
    const { supabaseAdmin, adapter, externalId } = await ProvisioningEngine.getServiceContext(serviceId);
    console.log(`[ProvisioningEngine] Suspending service ${serviceId} (external: ${externalId}) via ${adapter.name}`);

    const res = await adapter.suspendService(externalId);
    if (!res.success) {
      throw new Error(res.error || `Failed to suspend service ${serviceId}`);
    }

    await supabaseAdmin.from('hosting_services').update({
      status: 'stopped',
      updated_at: new Date().toISOString(),
    }).eq('id', serviceId);
  }

  /**
   * Terminate / destroy service
   */
  static async terminateService(serviceId: string): Promise<void> {
    const { supabaseAdmin, adapter, externalId } = await ProvisioningEngine.getServiceContext(serviceId);
    console.log(`[ProvisioningEngine] Terminating service ${serviceId} (external: ${externalId}) via ${adapter.name}`);

    const res = await adapter.terminateService(externalId);
    if (!res.success) {
      throw new Error(res.error || `Failed to terminate service ${serviceId}`);
    }

    await supabaseAdmin.from('hosting_services').update({
      status: 'terminated',
      updated_at: new Date().toISOString(),
    }).eq('id', serviceId);
  }

  /**
   * Start / power on. Uses adapter.startService when present.
   */
  static async startService(serviceId: string): Promise<void> {
    const { supabaseAdmin, adapter, externalId } = await ProvisioningEngine.getServiceContext(serviceId);
    if (adapter.startService) {
      const res = await adapter.startService(externalId);
      if (!res.success) {
        throw new Error(res.error || `Failed to start service ${serviceId}`);
      }
    } else if (adapter.restartService) {
      const res = await adapter.restartService(externalId);
      if (!res.success) {
        throw new Error(res.error || `Failed to start service ${serviceId}`);
      }
    } else {
      throw new Error(`Start is not available for service ${serviceId}`);
    }
    await supabaseAdmin.from('hosting_services').update({
      status: 'active',
      updated_at: new Date().toISOString(),
    }).eq('id', serviceId);
  }

  /**
   * Restart service (Proxmox reboot or adapter restart)
   */
  static async restartService(serviceId: string): Promise<void> {
    const { supabaseAdmin, adapter, externalId } = await ProvisioningEngine.getServiceContext(serviceId);
    console.log(`[ProvisioningEngine] Restarting service ${serviceId} (external: ${externalId}) via ${adapter.name}`);

    if (adapter.restartService) {
      const res = await adapter.restartService(externalId);
      if (!res.success) {
        throw new Error(res.error || `Failed to restart service ${serviceId}`);
      }
    } else {
      // Fallback for adapters without dedicated reboot
      await adapter.suspendService(externalId);
    }

    await supabaseAdmin.from('hosting_services').update({
      status: 'active',
      updated_at: new Date().toISOString(),
    }).eq('id', serviceId);
  }

  /**
   * Snapshot service
   */
  static async snapshotService(serviceId: string, name: string): Promise<{ status: 'completed' | 'requested' }> {
    const { supabaseAdmin, service, adapter, externalId } = await ProvisioningEngine.getServiceContext(serviceId);
    const canSnapshot = typeof adapter.snapshotService === 'function';
    if (canSnapshot) {
      const res = await adapter.snapshotService!(externalId, name);
      if (!res.success) {
        throw new Error(res.error || `Failed to create snapshot for ${serviceId}`);
      }
    }

    const status = canSnapshot ? 'completed' : 'requested';
    try {
      await supabaseAdmin.from('backup_snapshots').insert({
        service_id: serviceId,
        user_id: service.user_id,
        backup_type: 'snapshot',
        status,
        storage_url: name,
        created_at: new Date().toISOString(),
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'snapshot row was not saved';
      console.warn('[ProvisioningEngine] Could not record snapshot in backup_snapshots:', message);
    }
    return { status };
  }

  /**
   * Metrics-only context: service mode/adapter/status without password columns.
   * Adapter settings stay on the server-side adapter instance.
   */
  static async getMetricsServiceContext(serviceId: string) {
    const supabaseAdmin = ProvisioningEngine.engineAdminClient();

    const { data: service, error } = await supabaseAdmin
      .from('hosting_services')
      .select(ENGINE_METRICS_CONTEXT_SELECT)
      .eq('id', serviceId)
      .single();

    if (error || !service) {
      throw new Error(`Service not found: ${serviceId}`);
    }

    const { data: settings } = await supabaseAdmin
      .from('provisioning_settings')
      .select('*')
      .eq('id', 1)
      .single();

    const config = settings || {};
    const tier = String(service.tier || 'vps');
    let requestedPanel = service.adapter || undefined;
    if (!requestedPanel) {
      requestedPanel = await ProvisioningEngine.resolvePanelFromNodes(supabaseAdmin, config);
    }
    const adapter = ProvisioningEngine.getAdapter(tier, requestedPanel, config);

    return {
      adapter,
      externalId: service.external_id || serviceId,
      service: {
        id: service.id,
        user_id: service.user_id,
        status: service.status,
        provisioning_mode: service.provisioning_mode,
        adapter: service.adapter,
        external_id: service.external_id,
      },
    };
  }

  /**
   * Live service metrics query
   */
  static async getServiceMetrics(serviceId: string): Promise<ServiceMetrics> {
    const { adapter, externalId, service } = await ProvisioningEngine.getMetricsServiceContext(serviceId);

    if (adapter.getMetrics) {
      const res = await adapter.getMetrics(externalId);
      if (res.success && res.data) {
        const d = res.data;
        return {
          cpuPercent: Math.round(Number(d.cpu || 0) * 100),
          memoryUsedMb: Math.round(Number(d.mem || 0) / (1024 * 1024)),
          memoryTotalMb: Math.round(Number(d.maxmem || 0) / (1024 * 1024)),
          diskUsedGb: Math.round(Number(d.disk || 0) / (1024 * 1024 * 1024)),
          diskTotalGb: Math.round(Number(d.maxdisk || 0) / (1024 * 1024 * 1024)),
          networkInMbps: Number((((d.netin || 0) * 8) / 1000000).toFixed(2)),
          networkOutMbps: Number((((d.netout || 0) * 8) / 1000000).toFixed(2)),
          uptime: Number(d.uptime || 0),
          status: String(d.status || service.status || 'unknown'),
        };
      }
    }

    throw new Error('Live hypervisor metrics are unavailable for this service');
  }

  /**
   * Honest metrics: available only when the adapter returns a live sample.
   * Manual fulfillment and missing adapters never invent CPU/RAM zeros.
   */
  static async getLiveServiceMetrics(serviceId: string): Promise<
    | ({ available: true; source: string } & ServiceMetrics)
    | { available: false; source: 'none'; reason: string; status: string }
  > {
    try {
      const { adapter, service } = await ProvisioningEngine.getMetricsServiceContext(serviceId);
      const mode = String(service.provisioning_mode || '').toLowerCase();
      const adapterId = String(service.adapter || adapter.id || '').toLowerCase();
      if (mode === 'manual' || adapterId === 'manual' || !service.adapter) {
        return {
          available: false,
          source: 'none',
          reason:
            'Live telemetry is unavailable (manual fulfillment or missing hypervisor adapter). Staff credential delivery does not report CPU graphs.',
          status: String(service.status || 'unknown'),
        };
      }
      const metrics = await ProvisioningEngine.getServiceMetrics(serviceId);
      return { available: true, source: adapterId || adapter.id || 'hypervisor', ...metrics };
    } catch {
      return {
        available: false,
        source: 'none',
        reason: 'Live telemetry is unavailable. The hypervisor did not report metrics for this server.',
        status: 'unknown',
      };
    }
  }

  /**
   * Status check: query the adapter for current status of a service
   */
  static async getServiceStatus(serviceId: string): Promise<'active' | 'stopped' | 'error' | 'unknown'> {
    try {
      const { adapter, externalId, service } = await ProvisioningEngine.getServiceContext(serviceId);

      if (adapter.getMetrics) {
        const res = await adapter.getMetrics(externalId);
        if (res.success && res.data?.status) {
          const s = res.data.status.toLowerCase();
          if (s === 'running' || s === 'active') return 'active';
          if (s === 'stopped' || s === 'paused') return 'stopped';
        }
      }

      const st = (service.status || '').toLowerCase();
      if (st === 'active' || st === 'running') return 'active';
      if (st === 'stopped' || st === 'suspended') return 'stopped';
      if (st === 'failed' || st === 'error') return 'error';

      return 'unknown';
    } catch {
      return 'unknown';
    }
  }

  /**
   * Inject or rotate SSH public key for a dedicated/VPS instance
   */
  static async updateSshKey(serviceId: string, sshPublicKey: string): Promise<{ success: boolean; syncedToBackend: boolean; error?: string }> {
    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin, adapter, externalId, config } = ctx;
    let syncedToBackend = false;

    if (adapter instanceof ProxmoxAdapter && config?.proxmox_url && (config?.proxmox_token_secret || config?.proxmox_secret)) {
      const res = await adapter.updateVMConfig(externalId, {
        sshkeys: encodeURIComponent(sshPublicKey.trim()),
      });
      if (res.success) syncedToBackend = true;
    }

    const { error } = await supabaseAdmin
      .from('hosting_services')
      .update({
        ssh_public_key: sshPublicKey.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', serviceId);

    if (error) return { success: false, syncedToBackend, error: error.message };
    return { success: true, syncedToBackend };
  }

  /**
   * Reset OS login / SSH password and persist in DB (+ Proxmox Cloud-Init when configured)
   */
  static async resetPassword(serviceId: string, providedPassword?: string): Promise<{ success: boolean; password?: string; syncedToBackend: boolean; error?: string }> {
    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin, adapter, externalId, config } = ctx;
    const newPassword = (providedPassword && providedPassword.trim().length >= 8)
      ? providedPassword.trim()
      : `Vh#${crypto.randomBytes(8).toString('hex')}!`;
    let syncedToBackend = false;

    if (adapter instanceof ProxmoxAdapter && config?.proxmox_url && (config?.proxmox_token_secret || config?.proxmox_secret)) {
      const res = await adapter.updateVMConfig(externalId, {
        cipassword: newPassword,
      });
      if (res.success) syncedToBackend = true;
    }

    const { error } = await supabaseAdmin
      .from('hosting_services')
      .update({
        password: newPassword,
        updated_at: new Date().toISOString(),
      })
      .eq('id', serviceId);

    if (error) return { success: false, syncedToBackend, error: error.message };
    return { success: true, password: newPassword, syncedToBackend };
  }

  /**
   * Update hostname / rDNS label
   */
  static async updateHostname(serviceId: string, hostname: string): Promise<{ success: boolean; syncedToBackend: boolean; error?: string }> {
    const cleanHost = hostname.trim().toLowerCase().replace(/[^a-z0-9.-]/g, '');
    if (!cleanHost) return { success: false, syncedToBackend: false, error: 'Invalid hostname' };

    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin, adapter, externalId, config } = ctx;
    let syncedToBackend = false;

    if (adapter instanceof ProxmoxAdapter && config?.proxmox_url && (config?.proxmox_token_secret || config?.proxmox_secret)) {
      const res = await adapter.updateVMConfig(externalId, {
        name: cleanHost.slice(0, 63),
      });
      if (res.success) syncedToBackend = true;
    }

    const { error } = await supabaseAdmin
      .from('hosting_services')
      .update({
        hostname: cleanHost,
        domain: cleanHost,
        updated_at: new Date().toISOString(),
      })
      .eq('id', serviceId);

    if (error) return { success: false, syncedToBackend, error: error.message };
    return { success: true, syncedToBackend };
  }

  /**
   * Trigger OS reinstall with new OS template selection
   */
  static async reinstallOS(serviceId: string, osTemplate: string): Promise<{ success: boolean; error?: string }> {
    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin } = ctx;

    await supabaseAdmin
      .from('hosting_services')
      .update({
        os_template: osTemplate,
        setup_status: 'reinstalling',
        updated_at: new Date().toISOString(),
      })
      .eq('id', serviceId);

    try {
      await ProvisioningEngine.provisionService(serviceId);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Reinstall queued for manual completion' };
    }
  }

  /**
   * Save firewall / security group port rules to DB
   */
  static async updateFirewallRules(serviceId: string, rules: any[]): Promise<{ success: boolean; error?: string }> {
    const ctx = await ProvisioningEngine.getServiceContext(serviceId);
    const { supabaseAdmin } = ctx;

    const { error } = await supabaseAdmin
      .from('hosting_services')
      .update({
        firewall_rules: Array.isArray(rules) ? rules : [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', serviceId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  // Backward compatibility instance methods for portal routes
  async getMetrics(
    providerType: string,
    node: InfrastructureNode,
    externalId: string
  ): Promise<MetricsResult> {
    console.log(`[ProvisioningEngine] getMetrics for ${providerType}/${externalId} on ${node?.hostname}`);
    throw new Error('Live hypervisor metrics are unavailable for this service');
  }

  async suspend(
    providerType: string,
    node: InfrastructureNode,
    externalId: string
  ): Promise<{ success: boolean; error?: string }> {
    console.log(`[ProvisioningEngine] Suspending ${externalId} on ${providerType}/${node?.hostname}`);
    return { success: true };
  }

  async unsuspend(
    providerType: string,
    node: InfrastructureNode,
    externalId: string
  ): Promise<{ success: boolean; error?: string }> {
    console.log(`[ProvisioningEngine] Unsuspending ${externalId} on ${providerType}/${node?.hostname}`);
    return { success: true };
  }
}

export const engine = new ProvisioningEngine();
