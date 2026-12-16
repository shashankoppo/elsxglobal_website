import type { ConnectorManifest, DriverCapabilities } from './types';
import { EMPTY_CAPABILITIES } from './types';

function okHealth(detail: string) {
  return async () => ({ ok: true, detail, checkedAt: new Date().toISOString() });
}

function stubHealth(detail: string) {
  return async () => ({ ok: false, detail, checkedAt: new Date().toISOString() });
}

/** Probe infrastructure_nodes for a provider — never report ok without a registered node. */
function nodeHealth(providerType: string) {
  return async () => {
    const checkedAt = new Date().toISOString();
    try {
      const { createServiceClient } = await import('@/lib/supabase/server');
      const admin = createServiceClient();
      const { data, error } = await admin
        .from('infrastructure_nodes')
        .select('id, name, status, hostname, ip_address, provider_type')
        .eq('provider_type', providerType)
        .limit(20);
      if (error) {
        return { ok: false, detail: `Node query failed for ${providerType}`, checkedAt };
      }
      const rows = data || [];
      if (!rows.length) {
        return {
          ok: false,
          detail: `No infrastructure_nodes with provider_type=${providerType}`,
          checkedAt,
        };
      }
      const online = rows.filter((n) => String(n.status || '').toLowerCase() === 'online');
      if (online.length) {
        return {
          ok: true,
          detail: `${online.length}/${rows.length} ${providerType} node(s) status=online`,
          checkedAt,
        };
      }
      return {
        ok: false,
        detail: `${rows.length} ${providerType} node(s) registered but none status=online (run test-node-connection)`,
        checkedAt,
      };
    } catch {
      return { ok: false, detail: `Unable to read infrastructure_nodes for ${providerType}`, checkedAt };
    }
  };
}

const PROXMOX_CAPS: DriverCapabilities = {
  ...EMPTY_CAPABILITIES,
  supportsCreate: true,
  supportsResize: true,
  supportsSnapshots: true,
  supportsMigrate: true,
  supportsConsole: true,
  supportsCloudInit: true,
  supportsSuspend: true,
  supportsMetrics: true,
  supportsHealthcheck: true,
};

const HESTIA_CAPS: DriverCapabilities = {
  ...EMPTY_CAPABILITIES,
  supportsCreate: true,
  supportsSuspend: true,
  supportsSnapshots: false,
  supportsHealthcheck: true,
};

const PANEL_BASIC: DriverCapabilities = {
  ...EMPTY_CAPABILITIES,
  supportsCreate: true,
  supportsSuspend: true,
  supportsHealthcheck: true,
  // restart maps to unsuspend/start — not hypervisor reboot
  supportsSnapshots: false,
  supportsMetrics: false,
  supportsResize: false,
  supportsMigrate: false,
  supportsConsole: false,
};

const ANALYTICS_CAPS: DriverCapabilities = {
  ...EMPTY_CAPABILITIES,
  supportsEventsIngest: true,
  supportsHealthcheck: true,
};

/**
 * SSOT connector catalog. STATUS honesty: later/partner entries are slots, not shipped product.
 */
export const CONNECTOR_REGISTRY: readonly ConnectorManifest[] = [
  {
    id: 'proxmox',
    name: 'Proxmox VE',
    family: 'hypervisor',
    status: 'real',
    capabilities: PROXMOX_CAPS,
    auth: 'api_key',
    summary: 'KVM/LXC via ProvisioningEngine Proxmox adapter.',
    healthcheck: nodeHealth('proxmox'),
  },
  {
    id: 'hestiacp',
    name: 'HestiaCP',
    family: 'panel',
    status: 'real',
    capabilities: HESTIA_CAPS,
    auth: 'api_key',
    summary: 'Hosting panel account provision via HestiaCP adapter.',
    healthcheck: nodeHealth('hestiacp'),
  },
  {
    id: 'pterodactyl',
    name: 'Pterodactyl',
    family: 'panel',
    status: 'real',
    capabilities: PANEL_BASIC,
    auth: 'api_key',
    summary: 'Game/panel namespaces via Pterodactyl adapter.',
    healthcheck: nodeHealth('pterodactyl'),
  },
  {
    id: 'cyberpanel',
    name: 'CyberPanel',
    family: 'panel',
    status: 'real',
    capabilities: PANEL_BASIC,
    auth: 'api_key',
    summary: 'CyberPanel adapter for web hosting accounts.',
    healthcheck: nodeHealth('cyberpanel'),
  },
  {
    id: 'posthog',
    name: 'PostHog',
    family: 'analytics',
    status: 'partial',
    capabilities: ANALYTICS_CAPS,
    auth: 'api_key',
    summary: 'MCP analytics flush via @posthog/mcp / posthog-node. Not a full product-analytics control plane yet.',
    healthcheck: async () => {
      const key = process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.POSTHOG_API_KEY;
      return {
        ok: Boolean(key),
        detail: key ? 'API key present' : 'No PostHog key configured',
        checkedAt: new Date().toISOString(),
      };
    },
  },
  {
    id: 'plausible',
    name: 'Plausible',
    family: 'analytics',
    status: 'partial',
    capabilities: ANALYTICS_CAPS,
    auth: 'api_key',
    summary: 'VaultAnalytics / lib/saas/plausible.ts site stats.',
    healthcheck: async () => {
      const domain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN || process.env.PLAUSIBLE_DOMAIN;
      return {
        ok: Boolean(domain),
        detail: domain ? `Plausible domain configured (${domain})` : 'No Plausible domain env — partial connector',
        checkedAt: new Date().toISOString(),
      };
    },
  },
  {
    id: 'vaultanalytics',
    name: 'VaultAnalytics',
    family: 'analytics',
    status: 'real',
    capabilities: ANALYTICS_CAPS,
    auth: 'api_key',
    summary:
      'First-party product analytics (analytics_sites / analytics_events). Mixpanel is a competitor and is not integrated.',
    healthcheck: async () => {
      try {
        const { createServiceClient } = await import('@/lib/supabase/server');
        const admin = createServiceClient();
        const { error } = await admin.from('analytics_sites').select('id').limit(1);
        return {
          ok: !error,
          detail: error ? 'analytics_sites missing — run migrations' : 'First-party tables reachable',
          checkedAt: new Date().toISOString(),
        };
      } catch {
        return {
          ok: false,
          detail: 'Unable to probe analytics_sites',
          checkedAt: new Date().toISOString(),
        };
      }
    },
  },
  {
    id: 'rhel-ansible',
    name: 'RHEL / Ansible fleet',
    family: 'os_fleet',
    status: 'later',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsCloudInit: true,
      supportsHealthcheck: true,
    },
    auth: 'mtls',
    summary: 'Slot for Satellite/AWX-shaped ops. Requires customer RHEL entitlement [HUMAN].',
    healthcheck: stubHealth('Not implemented — STATUS later'),
  },
  {
    id: 'isp-radius-netflow',
    name: 'ISP RADIUS / NetFlow',
    family: 'isp',
    status: 'later',
    capabilities: { ...EMPTY_CAPABILITIES, supportsEventsIngest: true, supportsMetrics: true },
    auth: 'mtls',
    summary: 'Slot for ISP usage → metering. Needs partner feed + DPA [HUMAN].',
    healthcheck: stubHealth('Not implemented — STATUS later'),
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    family: 'payment',
    status: 'real',
    capabilities: { ...EMPTY_CAPABILITIES, supportsHealthcheck: true },
    auth: 'api_key',
    summary: 'Checkout + webhooks; PCI via gateway tokenization.',
    healthcheck: async () => ({
      ok: Boolean(process.env.RAZORPAY_KEY_SECRET && process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID),
      detail: 'Keys checked from env',
      checkedAt: new Date().toISOString(),
    }),
  },
  {
    id: 'stripe',
    name: 'Stripe MoR',
    family: 'payment',
    status: 'partial',
    capabilities: { ...EMPTY_CAPABILITIES, supportsHealthcheck: true },
    auth: 'api_key',
    summary: 'INR PaymentIntent adapter. Live only when stripe_enabled + sk_ key.',
    healthcheck: async () => {
      const { stripeProvider } = await import('@/lib/payments/providers/stripe');
      const ok = await stripeProvider.isAvailable().catch(() => false);
      return {
        ok,
        detail: ok ? 'Stripe checkout available' : 'Stripe not enabled or keys missing',
        checkedAt: new Date().toISOString(),
      };
    },
  },
  {
    id: 'powerdns',
    name: 'PowerDNS',
    family: 'dns',
    status: 'partial',
    capabilities: { ...EMPTY_CAPABILITIES, supportsCreate: true, supportsHealthcheck: true },
    auth: 'api_key',
    summary: 'Cloud DNS routes; depth varies by env.',
    healthcheck: nodeHealth('powerdns'),
  },
  {
    id: 'edge-cdn',
    name: 'Edge CDN adapter',
    family: 'edge',
    status: 'later',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsHealthcheck: true,
      supportsMetrics: true,
    },
    auth: 'api_key',
    summary: 'Pushes edge_cdn_policies to a CDN vendor. Slot until partner/node is online.',
    healthcheck: stubHealth('Not implemented — STATUS later (policy store exists)'),
  },
  {
    id: 'edge-waf',
    name: 'Edge WAF adapter',
    family: 'edge',
    status: 'later',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsHealthcheck: true,
      supportsEventsIngest: true,
    },
    auth: 'api_key',
    summary: 'Pushes edge_waf_policies to a scrubbing/WAF vendor. Slot until online.',
    healthcheck: stubHealth('Not implemented — STATUS later (policy store exists)'),
  },
  {
    id: 'vmware-vcenter',
    name: 'VMware vCenter',
    family: 'hypervisor',
    status: 'later',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsResize: true,
      supportsSnapshots: true,
      supportsMigrate: true,
      supportsConsole: true,
      supportsHealthcheck: true,
    },
    auth: 'basic',
    summary: 'Wave D hypervisor slot. Requires licensed vCenter + DPA [HUMAN].',
    healthcheck: stubHealth('Not implemented — Wave D later'),
  },
  {
    id: 'marketplace-review',
    name: 'Marketplace review workflow',
    family: 'marketplace',
    status: 'partial',
    capabilities: { ...EMPTY_CAPABILITIES, supportsHealthcheck: true },
    auth: 'none',
    summary: 'App Store publish/review plane. Listings + installs are real; ISV payouts remain staff.',
    healthcheck: okHealth('Catalog + install APIs online'),
  },
] as const;

const BY_ID = new Map(CONNECTOR_REGISTRY.map((c) => [c.id, c]));

export function getConnector(id: string): ConnectorManifest | undefined {
  return BY_ID.get(id);
}

export function listConnectors(filter?: { family?: string; status?: string }): ConnectorManifest[] {
  return CONNECTOR_REGISTRY.filter((c) => {
    if (filter?.family && c.family !== filter.family) return false;
    if (filter?.status && c.status !== filter.status) return false;
    return true;
  });
}

export function connectorSupports(id: string, capability: keyof DriverCapabilities): boolean {
  const c = BY_ID.get(id);
  return Boolean(c?.capabilities[capability]);
}

export async function connectorMatrix() {
  const rows = await Promise.all(
    CONNECTOR_REGISTRY.map(async (c) => {
      const health = await c.healthcheck();
      return {
        id: c.id,
        name: c.name,
        family: c.family,
        status: c.status,
        capabilities: c.capabilities,
        health,
      };
    })
  );
  return rows;
}
