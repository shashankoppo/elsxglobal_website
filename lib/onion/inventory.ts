import { getActivePlans, type PlanDefinition } from '@/lib/platform/plan-registry';
import { getConnector } from '@/lib/modules/connectors';

export const MIN_SERVICE_NAME = 2;
export const MAX_SERVICE_NAME = 80;
export const MAX_LIST_ROWS = 50;
export const MAX_OPEN_MAPPINGS = 1;

export const ONION_STATUSES = ['pending_manual', 'provisioning', 'active', 'failed', 'disabled'] as const;
export type OnionInventoryStatus = (typeof ONION_STATUSES)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ONION_V2_RE = /^[a-z2-7]{16}\.onion$/;
const ONION_V3_RE = /^[a-z2-7]{56}\.onion$/;

export const ONION_SELECT =
  'id, name, onion_hostname, target_service_id, status, provider, created_at, updated_at';

export type OnionCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

export type OnionAdapterView = {
  configured: boolean;
  reachable: boolean;
  fleet: false;
  mapsHostnames: false;
  title: string;
  detail: string;
  checkedAt: string | null;
};

export type OnionServiceView = {
  id: string;
  name: string;
  onionHostname: string | null;
  hostnameRecorded: boolean;
  hostnameValid: boolean;
  targetServiceId: string | null;
  inventoryStatus: OnionInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  liveReachable: null;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeServiceName(raw: unknown): string | null {
  const input = String(raw || '');
  if (/[\0\r\n<>]/.test(input)) return null;
  const name = input.trim().replace(/\s+/g, ' ');
  if (name.length < MIN_SERVICE_NAME || name.length > MAX_SERVICE_NAME) return null;
  return name;
}

export function sanitizeTargetServiceId(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim();
  if (!isUuid(value)) return null;
  return value;
}

export function sanitizeRecordedHostname(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const host = String(raw).trim().toLowerCase().replace(/\.$/, '');
  if (!host) return null;
  return host;
}

export function isOnionHostname(value: string | null): boolean {
  if (!value) return false;
  return ONION_V2_RE.test(value) || ONION_V3_RE.test(value);
}

export function inventoryStatus(raw: unknown): OnionInventoryStatus {
  const value = String(raw || 'pending_manual').toLowerCase();
  if (
    value === 'provisioning' ||
    value === 'active' ||
    value === 'failed' ||
    value === 'disabled'
  ) {
    return value;
  }
  return 'pending_manual';
}

export function inventoryStatusLabel(status: OnionInventoryStatus): string {
  if (status === 'disabled') return 'Disabled on this account';
  if (status === 'failed') return 'Recorded as failed';
  if (status === 'provisioning') return 'Staff marked provisioning';
  if (status === 'active') return 'Inventory marked active';
  return 'Waiting for staff fulfillment';
}

export function runtimeStatusLabel(hostnameValid: boolean): string {
  if (hostnameValid) return 'Hostname recorded; live Tor reachability is not probed';
  return 'No .onion hostname recorded yet';
}

export function isOpenMapping(status: OnionInventoryStatus): boolean {
  return status !== 'disabled' && status !== 'failed';
}

export function adapterFromProbe(input: {
  configured: boolean;
  reachable: boolean;
  checkedAt?: string | null;
}): OnionAdapterView {
  if (!input.configured) {
    return {
      configured: false,
      reachable: false,
      fleet: false,
      mapsHostnames: false,
      title: 'Tor control URL is not configured',
      detail:
        'Onion requests stay pending until staff fulfill them. This desk does not generate .onion addresses, operate Tor relays, or publish an anonymity SLA.',
      checkedAt: input.checkedAt || null,
    };
  }
  if (!input.reachable) {
    return {
      configured: true,
      reachable: false,
      fleet: false,
      mapsHostnames: false,
      title: 'Tor control URL is set but did not answer',
      detail:
        'The tor-onion connector is configured, but the control URL did not answer. Hostnames are still recorded by staff. Reachability of customer onions is not probed.',
      checkedAt: input.checkedAt || null,
    };
  }
  return {
    configured: true,
    reachable: true,
    fleet: false,
    mapsHostnames: false,
    title: 'Tor control URL answered',
    detail:
      'The tor-onion connector reached the configured control URL. That probe is not a mapped hostname and not Tor network operation. A .onion address appears on this desk only after staff record it.',
    checkedAt: input.checkedAt || null,
  };
}

export async function probeOnionAdapter(): Promise<OnionAdapterView> {
  const configured = Boolean(process.env.TOR_CONTROL_URL?.trim());
  const checkedAt = new Date().toISOString();
  if (!configured) {
    return adapterFromProbe({ configured: false, reachable: false, checkedAt });
  }
  const connector = getConnector('tor-onion');
  if (!connector) {
    return adapterFromProbe({ configured: true, reachable: false, checkedAt });
  }
  try {
    const health = await connector.healthcheck();
    return adapterFromProbe({
      configured: true,
      reachable: Boolean(health.ok),
      checkedAt: health.checkedAt || checkedAt,
    });
  } catch {
    return adapterFromProbe({ configured: true, reachable: false, checkedAt });
  }
}

export function catalogPlans(): OnionCatalogPlan[] {
  return getActivePlans('privacy').map((plan: PlanDefinition) => ({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    monthlyPaise: plan.price_monthly_paise,
    features: plan.features,
  }));
}

export function honestyCopy() {
  return 'This desk stores onion hosting requests for the signed-in account. Staff fulfill eligible mappings. It does not invent .onion addresses, operate the Tor network, probe hidden-service reachability, or offer an anonymity SLA.';
}

export function meterCopy() {
  return {
    liveReachable: null as boolean | null,
    circuitCount: null as number | null,
    requests: null as number | null,
    detail: 'Live onion reachability, circuit counts, and request volume are not published on this desk.',
  };
}

export function backendCopy(adapter: OnionAdapterView) {
  return {
    ...adapter,
    title: adapter.title,
    detail: adapter.detail,
  };
}

export function mapService(row: {
  id?: unknown;
  name?: unknown;
  onion_hostname?: unknown;
  target_service_id?: unknown;
  status?: unknown;
  provider?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}): OnionServiceView {
  const status = inventoryStatus(row.status);
  const hostname = sanitizeRecordedHostname(row.onion_hostname);
  const hostnameValid = isOnionHostname(hostname);
  const target = row.target_service_id ? String(row.target_service_id) : '';
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    onionHostname: hostnameValid ? hostname : null,
    hostnameRecorded: hostnameValid,
    hostnameValid,
    targetServiceId: target && isUuid(target) ? target : null,
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(hostnameValid),
    provider: String(row.provider || 'tor-onion'),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
    liveReachable: null,
  };
}
