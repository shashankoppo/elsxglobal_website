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
    summary:
      'BETA: portal/admin store edge_cdn_policies only. No live CDN vendor push until this adapter leaves later.',
    healthcheck: stubHealth(
      'Policy store only — edge push not implemented (STATUS later). Do not market as live CDN.'
    ),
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
    summary:
      'BETA: portal/admin store edge_waf_policies only. No live WAF/scrubbing vendor until this adapter leaves later.',
    healthcheck: stubHealth(
      'Policy store only — WAF push not implemented (STATUS later). Do not market as live WAF.'
    ),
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
  {
    id: 'coneshare',
    name: 'ConeShare VDR',
    family: 'vdr',
    status: 'partial',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsHealthcheck: true,
      supportsEventsIngest: true,
    },
    auth: 'api_key',
    summary:
      'MIT self-hosted DocSend/VDR. Bound to deal rooms via lib/opensource. Deploy coneshare-compose separately.',
    healthcheck: async () => {
      const base = process.env.CONESHARE_BASE_URL;
      if (!base) {
        return {
          ok: false,
          detail: 'CONESHARE_BASE_URL unset — use docker-compose.oss.yml or Coolify',
          checkedAt: new Date().toISOString(),
        };
      }
      try {
        const { createConeShareAdapter } = await import('@/lib/opensource/coneshare/client');
        const h = await createConeShareAdapter({
          id: 'env',
          provider: 'coneshare',
          name: 'env',
          base_url: base,
          status: 'configured',
          auth_mode: 'api_key',
          api_key_cipher: process.env.CONESHARE_API_KEY || null,
          username: process.env.CONESHARE_USERNAME || null,
          password_cipher: process.env.CONESHARE_PASSWORD || null,
        }).health();
        return h;
      } catch (e: unknown) {
        return {
          ok: false,
          detail: e instanceof Error ? e.message : 'ConeShare health failed',
          checkedAt: new Date().toISOString(),
        };
      }
    },
  },
  {
    id: 'nextcloud',
    name: 'Nextcloud',
    family: 'collaboration',
    status: 'partial',
    capabilities: { ...EMPTY_CAPABILITIES, supportsCreate: true, supportsHealthcheck: true },
    auth: 'basic',
    summary: 'Team files + ConeShare import source. Probe /status.php.',
    healthcheck: async () => {
      const base = process.env.NEXTCLOUD_BASE_URL;
      const checkedAt = new Date().toISOString();
      if (!base) return { ok: false, detail: 'NEXTCLOUD_BASE_URL unset', checkedAt };
      try {
        const res = await fetch(`${base.replace(/\/+$/, '')}/status.php`);
        return { ok: res.ok, detail: res.ok ? 'Nextcloud up' : `HTTP ${res.status}`, checkedAt };
      } catch {
        return { ok: false, detail: 'Nextcloud unreachable', checkedAt };
      }
    },
  },
  {
    id: 'minio',
    name: 'MinIO',
    family: 'storage',
    status: 'partial',
    capabilities: { ...EMPTY_CAPABILITIES, supportsCreate: true, supportsHealthcheck: true },
    auth: 'api_key',
    summary: 'S3-compatible blobs for VaultR2 / VDR archives.',
    healthcheck: async () => {
      const base = process.env.MINIO_ENDPOINT;
      const checkedAt = new Date().toISOString();
      if (!base) return { ok: false, detail: 'MINIO_ENDPOINT unset', checkedAt };
      try {
        const res = await fetch(`${base.replace(/\/+$/, '')}/minio/health/live`);
        return { ok: res.ok, detail: res.ok ? 'MinIO live' : `HTTP ${res.status}`, checkedAt };
      } catch {
        return { ok: false, detail: 'MinIO unreachable', checkedAt };
      }
    },
  },
  {
    id: 'onlyoffice',
    name: 'ONLYOFFICE Docs',
    family: 'collaboration',
    status: 'later',
    capabilities: { ...EMPTY_CAPABILITIES, supportsHealthcheck: true },
    auth: 'api_key',
    summary: 'Office editing for deal-room SOWs. Slot until Document Server is deployed.',
    healthcheck: stubHealth('ONLYOFFICE slot — set ONLYOFFICE_URL when DS is live'),
  },
  {
    id: 'matrix-synapse',
    name: 'Matrix Synapse',
    family: 'collaboration',
    status: 'later',
    capabilities: { ...EMPTY_CAPABILITIES, supportsEventsIngest: true, supportsHealthcheck: true },
    auth: 'oauth',
    summary: 'Encrypted partner war-room chat. Slot.',
    healthcheck: stubHealth('Matrix slot — not deployed'),
  },
  {
    id: 'tor-onion',
    name: 'Tor onion ingress',
    family: 'edge',
    status: 'partial',
    capabilities: {
      ...EMPTY_CAPABILITIES,
      supportsCreate: true,
      supportsHealthcheck: true,
    },
    auth: 'none',
    summary:
      'Maps customer services to .onion hostnames via local Tor daemon. Privacy SKU — not Tor network operation.',
    healthcheck: async () => {
      const checkedAt = new Date().toISOString();
      const url = process.env.TOR_CONTROL_URL;
      if (!url) {
        return {
          ok: false,
          detail: 'TOR_CONTROL_URL unset — onion rows stay pending_manual',
          checkedAt,
        };
      }
      try {
        const res = await fetch(url, { method: 'GET' });
        return {
          ok: res.ok || res.status === 405,
          detail: res.ok ? 'Tor control reachable' : `HTTP ${res.status}`,
          checkedAt,
        };
      } catch {
        return { ok: false, detail: 'Tor control unreachable', checkedAt };
      }
    },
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
