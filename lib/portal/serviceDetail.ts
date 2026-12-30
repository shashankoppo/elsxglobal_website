/**
 * Portal VPS / hosting service detail — identity, credential delivery, and
 * capability flags. Live power, metrics, firewall, and OS controls stay off
 * unless a real hypervisor adapter is on the service.
 */

import { getPlan } from '@/lib/platform/plan-registry';
import { resolveAccessFields } from '@/lib/console/accessFields';
import { isLaunchableConsoleUrl } from '@/lib/console/guacamole';

export type ServiceRow = Record<string, unknown>;

export type CredentialState =
  | 'awaiting_payment'
  | 'awaiting_credentials'
  | 'delivered'
  | 'incomplete'
  | 'not_applicable';

export type ServiceCapabilities = {
  powerLive: boolean;
  metricsPossible: boolean;
  consoleBound: boolean;
  firewallLive: boolean;
  osReinstallLive: boolean;
  staffManaged: boolean;
};

const LIVE_ADAPTERS = new Set(['proxmox', 'hestiacp', 'pterodactyl', 'cyberpanel']);
const HOST_CREDENTIAL_CATEGORIES = new Set([
  'vps',
  'cloud_vps',
  'dedicated',
  'cloud_vpn',
  'shared_hosting',
  'wordpress',
  'email_hosting',
  'website_builder',
]);

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

export function staffManagedService(service: ServiceRow): boolean {
  const mode = asText(service.provisioning_mode).toLowerCase();
  const adapter = asText(service.adapter).toLowerCase();
  if (mode === 'manual' || adapter === 'manual') return true;
  if (!adapter) return true;
  return false;
}

export function liveHypervisorAdapter(service: ServiceRow): string | null {
  if (staffManagedService(service)) return null;
  const adapter = asText(service.adapter).toLowerCase();
  return LIVE_ADAPTERS.has(adapter) ? adapter : null;
}

export function serviceConsoleBound(service: ServiceRow): boolean {
  const specs =
    service.specs_json && typeof service.specs_json === 'object'
      ? (service.specs_json as Record<string, unknown>)
      : {};
  const endpoints =
    service.access_endpoints && typeof service.access_endpoints === 'object'
      ? (service.access_endpoints as Record<string, unknown>)
      : {};
  const absolute = asText(
    service.web_console_url || endpoints.web_console || endpoints.guacamole || specs.guacamole_url
  );
  if (isLaunchableConsoleUrl(absolute)) return true;
  const connectionId = asText(specs.guacamole_connection_id || specs.guacamole_connection);
  return Boolean(connectionId);
}

export function isDomainServiceRecord(service: ServiceRow): boolean {
  if (asText(service.tier).toLowerCase() === 'domain') return true;
  if (/domain registration$/i.test(asText(service.plan_name))) return true;
  const planId = asText(service.plan_id);
  return Boolean(planId && getPlan(planId)?.category === 'domains');
}

export function serviceUsesHostCredentials(service: ServiceRow): boolean {
  if (isDomainServiceRecord(service)) return false;
  const planId = asText(service.plan_id);
  const plan = planId ? getPlan(planId) : undefined;
  if (plan?.category) return HOST_CREDENTIAL_CATEGORIES.has(plan.category);
  const tier = asText(service.tier).toLowerCase();
  const planName = asText(service.plan_name).toLowerCase();
  if (planId.toLowerCase().startsWith('email-') || tier === 'email' || /\bemail\b/.test(planName)) return true;
  if (/\bvps\b|\bdedicated\b|\bshared\b|\bwordpress\b/.test(planName) || HOST_CREDENTIAL_CATEGORIES.has(tier)) return true;
  if (!planId && !tier && !planName) return true;
  return /\bvps\b|\bdedicated\b/.test(planName);
}

export function credentialState(service: ServiceRow): CredentialState {
  const status = asText(service.status).toLowerCase();
  const setup = asText(service.setup_status).toLowerCase();
  if (isDomainServiceRecord(service) && (status === 'active' || setup === 'ready' || setup === 'delivered')) {
    return 'not_applicable';
  }
  if (['pending_payment', 'pending', 'payment_cancelled', 'payment_failed'].includes(status) || setup === 'awaiting_activation') {
    return 'awaiting_payment';
  }
  if (!serviceUsesHostCredentials(service)) {
    return 'not_applicable';
  }
  if (
    setup === 'awaiting_credentials' ||
    setup === 'awaiting_setup' ||
    status === 'pending_provisioning' ||
    status === 'provisioning'
  ) {
    return 'awaiting_credentials';
  }
  const access = resolveAccessFields({
    notes: service.manual_setup_notes,
    password: service.password,
    login: service.username,
  });
  const hasSecret = Boolean(access.password || asText(service.password) || asText(service.console_password));
  const hasHost = Boolean(asText(service.hostname) || asText(service.domain) || asText(service.ip_address));
  const hasConsole = serviceConsoleBound(service);
  if (setup === 'ready' || status === 'active' || status === 'running') {
    if (hasSecret || hasConsole || asText(service.ip_address)) return 'delivered';
    if (hasHost) return 'incomplete';
    return 'incomplete';
  }
  return 'not_applicable';
}

export function credentialStateLabel(state: CredentialState): string {
  switch (state) {
    case 'awaiting_payment':
      return 'Waiting for payment';
    case 'awaiting_credentials':
      return 'Waiting for staff to deliver credentials';
    case 'delivered':
      return 'Credentials delivered';
    case 'incomplete':
      return 'Server saved; login details not complete yet';
    default:
      return 'No credential delivery on this record';
  }
}

export function serviceCapabilities(service: ServiceRow): ServiceCapabilities {
  const live = liveHypervisorAdapter(service);
  return {
    powerLive: Boolean(live),
    metricsPossible: Boolean(live),
    consoleBound: serviceConsoleBound(service),
    firewallLive: false,
    osReinstallLive: false,
    staffManaged: staffManagedService(service),
  };
}

export function planAllocation(service: ServiceRow): {
  planId: string;
  planName: string;
  vcpu: string;
  ram: string;
  disk: string;
} {
  const planId = asText(service.plan_id);
  const catalog = planId ? getPlan(planId) : undefined;
  const specs =
    service.specs_json && typeof service.specs_json === 'object'
      ? (service.specs_json as { vcpu?: number; ram_gb?: number; disk_gb?: number })
      : {};
  const feature = (pattern: RegExp) => catalog?.features.find((item) => pattern.test(item)) || '';
  return {
    planId,
    planName: asText(service.plan_name) || catalog?.name || 'Hosting plan',
    vcpu: specs.vcpu ? `${specs.vcpu} vCPU` : feature(/vCPU/i) || 'See plan',
    ram: specs.ram_gb ? `${specs.ram_gb} GB` : feature(/RAM/i) || 'See plan',
    disk: specs.disk_gb ? `${specs.disk_gb} GB` : feature(/NVMe|Storage/i) || 'See plan',
  };
}

export function formatIstDate(value: unknown): string {
  const raw = asText(value);
  if (!raw) return 'Not recorded';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function billingCycleLabel(value: unknown): string {
  const cycle = asText(value).toLowerCase();
  if (!cycle) return 'Not recorded';
  if (cycle === 'annual' || cycle === 'yearly') return 'Annual';
  if (cycle === 'semi_annual' || cycle === 'semiannual') return 'Semi-annual';
  if (cycle === 'monthly') return 'Monthly';
  return cycle.replace(/_/g, ' ');
}

