/**
 * Staff hosting-power operator helpers — inventory mapping only.
 * Never returns customer passwords, invents live power, console, firewall,
 * OS reinstall, or zero telemetry. Default fulfillment stays staff-managed
 * until a live node adapter is assigned.
 */

import { resolveServiceConsole } from '@/lib/console/guacamole';
import {
  asText,
  credentialState,
  credentialStateLabel,
  isUuid,
  liveHypervisorAdapter,
  planAllocation,
  serviceCapabilities,
  serviceConsoleBound,
  staffManagedService,
  type ServiceRow,
} from '@/lib/portal/serviceDetail';

const SECRET_KEYS =
  /secret|password|token|credential|manual_setup_notes|ssh_public_key|username|api_key/i;

export { isUuid };

export type AdminHostingService = {
  id: string;
  userId: string;
  tenantId: string;
  ownerEmail: string;
  ownerLabel: string;
  hostname: string;
  planId: string;
  planName: string;
  status: string;
  location: string;
  fulfillmentMode: string;
  fulfillmentLabel: string;
  adapter: string;
  adapterLabel: string;
  powerLive: boolean;
  powerStatusLabel: string;
  staffManaged: boolean;
  consoleBound: boolean;
  consoleUrl: string | null;
  credentialState: string;
  credentialLabel: string;
  ipAddress: string;
  ipv6Address: string;
  osTemplate: string;
  billingCycle: string;
  setupStatus: string;
  externalId: string;
  nodeId: string;
  sshPort: string;
  vcpu: string;
  ram: string;
  disk: string;
  firewallLive: false;
  osReinstallLive: false;
  metricsCollected: false;
  createdAt: string;
  updatedAt: string;
  renewsAt: string;
};

type HostingRow = ServiceRow & {
  id?: unknown;
  user_id?: unknown;
  org_id?: unknown;
  plan_id?: unknown;
  plan_name?: unknown;
  hostname?: unknown;
  domain?: unknown;
  status?: unknown;
  location?: unknown;
  provisioning_mode?: unknown;
  adapter?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  password?: unknown;
  username?: unknown;
  manual_setup_notes?: unknown;
};

/**
 * Server select may include password/notes only so credential state can be
 * derived. Mapped staff payloads never return those columns.
 */
export const HOSTING_POWER_STAFF_SELECT =
  'id, user_id, org_id, order_id, plan_id, plan_name, hostname, domain, status, setup_status, provisioning_mode, adapter, location, ip_address, ipv6_address, os_template, billing_cycle, web_console_url, access_endpoints, specs_json, external_id, node_id, ssh_port, created_at, updated_at, next_renewal_at, renewal_date, password, username, manual_setup_notes';

export const HOSTING_POWER_INVENTORY_LIMIT = 200;

export function ownerLookupId(row: { user_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  return isUuid(userId) ? userId : '';
}

export function tenantLabel(row: HostingRow): string {
  const orgId = asText(row.org_id);
  if (orgId) return orgId;
  return asText(row.user_id);
}

export function fulfillmentMode(row: HostingRow): string {
  const mode = asText(row.provisioning_mode).toLowerCase();
  if (mode) return mode;
  return staffManagedService(row) ? 'manual' : 'auto';
}

export function fulfillmentLabel(row: HostingRow): string {
  return staffManagedService(row) ? 'Staff-managed' : 'Adapter-assigned';
}

export function powerStatusLabel(row: HostingRow): string {
  const live = liveHypervisorAdapter(row);
  if (live) return `Adapter ${live} — power live on stored adapter`;
  return 'Staff-managed — power not live';
}

export function staffHostingPowerHonestyCopy() {
  return {
    title: 'Hosting power inventory',
    detail:
      'Default fulfillment is staff-managed until a node adapter is assigned. Power stays off unless the stored adapter is a live hypervisor. This desk does not invent console, firewall, OS reinstall, or telemetry. Customer passwords never leave the server.',
    powerLiveDefault: false as const,
    firewallLive: false as const,
    osReinstallLive: false as const,
    metricsCollected: false as const,
  };
}

export function hostingPowerInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No hosting services',
    hint: 'Empty is correct — nothing is simulated. Staff-managed rows appear after fulfillment writes a hosting_services record.',
  };
}

export function stripHostingPowerSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out as T;
}

function consoleUrlFor(row: HostingRow): string | null {
  if (!serviceConsoleBound(row)) return null;
  const launch = resolveServiceConsole({
    web_console_url: asText(row.web_console_url) || null,
    access_endpoints:
      row.access_endpoints && typeof row.access_endpoints === 'object'
        ? (row.access_endpoints as Record<string, unknown>)
        : null,
    specs_json:
      row.specs_json && typeof row.specs_json === 'object'
        ? (row.specs_json as Record<string, unknown>)
        : null,
  });
  return launch.url;
}

export function mapAdminHostingService(row: HostingRow, ownerEmail: string): AdminHostingService {
  const capabilities = serviceCapabilities(row);
  const allocation = planAllocation(row);
  const credentials = credentialState(row);
  const resolvedEmail = ownerEmail || '';
  const hostname = asText(row.hostname) || asText(row.domain) || 'Hostname not stored';
  return {
    id: asText(row.id),
    userId: asText(row.user_id),
    tenantId: tenantLabel(row),
    ownerEmail: resolvedEmail,
    ownerLabel: resolvedEmail || 'Email unavailable',
    hostname,
    planId: allocation.planId,
    planName: allocation.planName,
    status: asText(row.status) || 'unknown',
    location: asText(row.location) || 'Not stored',
    fulfillmentMode: fulfillmentMode(row),
    fulfillmentLabel: fulfillmentLabel(row),
    adapter: asText(row.adapter) || (capabilities.staffManaged ? 'manual' : ''),
    adapterLabel: liveHypervisorAdapter(row) || (capabilities.staffManaged ? 'None assigned' : asText(row.adapter) || 'None assigned'),
    powerLive: capabilities.powerLive,
    powerStatusLabel: powerStatusLabel(row),
    staffManaged: capabilities.staffManaged,
    consoleBound: capabilities.consoleBound,
    consoleUrl: consoleUrlFor(row),
    credentialState: credentials,
    credentialLabel: credentialStateLabel(credentials),
    ipAddress: asText(row.ip_address),
    ipv6Address: asText(row.ipv6_address),
    osTemplate: asText(row.os_template),
    billingCycle: asText(row.billing_cycle),
    setupStatus: asText(row.setup_status),
    externalId: asText(row.external_id),
    nodeId: asText(row.node_id),
    sshPort: asText(row.ssh_port) || '22',
    vcpu: allocation.vcpu,
    ram: allocation.ram,
    disk: allocation.disk,
    firewallLive: false,
    osReinstallLive: false,
    metricsCollected: false,
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    renewsAt: asText(row.next_renewal_at) || asText(row.renewal_date),
  };
}

export function hostingServiceMatchesQuery(service: AdminHostingService, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    service.hostname,
    service.id,
    service.userId,
    service.tenantId,
    service.ownerEmail,
    service.ownerLabel,
    service.planName,
    service.planId,
    service.status,
    service.location,
    service.fulfillmentMode,
    service.fulfillmentLabel,
    service.adapter,
    service.adapterLabel,
    service.powerStatusLabel,
    service.credentialLabel,
    service.ipAddress,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeHostingServices(services: AdminHostingService[]) {
  return {
    services: services.length,
    staffManaged: services.filter((item) => item.staffManaged).length,
    powerLive: services.filter((item) => item.powerLive).length,
    pendingCredentials: services.filter((item) => item.credentialState === 'awaiting_credentials').length,
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function staffPayloadLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return (
    /"(console_)?password"\s*:/i.test(text) ||
    /"manual_setup_notes"\s*:/i.test(text) ||
    /"(console_)?username"\s*:/i.test(text)
  );
}

export function powerActionAllowed(service: Pick<AdminHostingService, 'powerLive'>): boolean {
  return service.powerLive === true;
}
