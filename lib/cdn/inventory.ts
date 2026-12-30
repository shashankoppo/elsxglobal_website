import { getActivePlans, type PlanDefinition } from '@/lib/platform/plan-registry';

export const MIN_POLICY_NAME = 2;
export const MAX_POLICY_NAME = 80;
export const MIN_CACHE_TTL = 60;
export const MAX_CACHE_TTL = 86400;
export const DEFAULT_CACHE_TTL = 3600;
export const MAX_ORIGIN_URL = 2048;
export const MAX_POLICY_ROWS = 100;

export const CDN_STATUSES = ['draft', 'provisioning', 'active', 'failed', 'disabled'] as const;
export type CdnInventoryStatus = (typeof CDN_STATUSES)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HOST_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

export const ADAPTER_ABSENT = {
  configured: false,
  reachable: false,
  fleet: false,
  status: 'later' as const,
  title: 'CDN adapter is not attached',
  detail:
    'Policy names, domains, origins, and cache TTL values are stored for this signed-in account. The edge-cdn connector is still later, so this desk does not push to a live CDN, publish cache hit rates, or draw a PoP map.',
} as const;

export type CdnCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

export type CdnPolicyView = {
  id: string;
  name: string;
  domain: string | null;
  originUrl: string | null;
  cacheTtlSeconds: number;
  inventoryStatus: CdnInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  cacheHitRate: null;
  pops: null;
  bandwidthBytes: null;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function isHostname(value: string): boolean {
  const host = value.replace(/\.$/, '').toLowerCase();
  if (!host || host.length > 253) return false;
  const labels = host.split('.');
  return labels.every((label) => label.length >= 1 && label.length <= 63 && HOST_LABEL_RE.test(label));
}

export function sanitizePolicyName(raw: unknown): string | null {
  const input = String(raw || '');
  if (/[\0\r\n<>]/.test(input)) return null;
  const name = input.trim().replace(/\s+/g, ' ');
  if (name.length < MIN_POLICY_NAME || name.length > MAX_POLICY_NAME) return null;
  return name;
}

export function sanitizePolicyDomain(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const domain = String(raw)
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
  if (!domain) return undefined;
  if (domain.length > 253 || domain.includes('..') || domain.includes('/') || domain.includes(':')) return null;
  if (!domain.includes('.') || !isHostname(domain)) return null;
  return domain;
}

export function sanitizeOriginUrl(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim();
  if (!value) return undefined;
  if (value.length > MAX_ORIGIN_URL) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function sanitizeCacheTtl(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const ttl = Math.floor(value);
  if (ttl < MIN_CACHE_TTL || ttl > MAX_CACHE_TTL) return null;
  return ttl;
}

export function sanitizeInventoryStatus(raw: unknown): 'draft' | 'disabled' | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).trim().toLowerCase();
  if (value === 'draft' || value === 'disabled') return value;
  return null;
}

export function inventoryStatus(raw: unknown): CdnInventoryStatus {
  const value = String(raw || 'draft').toLowerCase();
  if (value === 'provisioning' || value === 'active' || value === 'failed' || value === 'disabled') {
    return value;
  }
  return 'draft';
}

export function inventoryStatusLabel(status: CdnInventoryStatus): string {
  if (status === 'disabled') return 'Disabled in inventory';
  if (status === 'failed') return 'Recorded as failed';
  if (status === 'provisioning') return 'Queued for adapter';
  if (status === 'active') return 'Inventory marked active';
  return 'Policy stored';
}

export function runtimeStatusLabel(): string {
  return 'Adapter not attached';
}

export function adapterProbe() {
  const varnish = String(process.env.VARNISH_URL || process.env.NGINX_CACHE_URL || '').trim();
  if (varnish) {
    return {
      configured: true,
      reachable: false,
      fleet: false,
      status: 'later' as const,
      title: 'OSS cache adapter configured',
      detail:
        'Public /c/ requests prefer the configured Varnish or nginx cache. The in-process origin cache remains the fallback. This is not a global PoP fleet.',
    };
  }
  return { ...ADAPTER_ABSENT };
}

export function catalogPlans(): CdnCatalogPlan[] {
  return getActivePlans('cdn').map((plan: PlanDefinition) => ({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    monthlyPaise: plan.price_monthly_paise,
    features: plan.features.filter((feature) => !/anycast|PoP|cache hit|Cloudflare|CloudFront/i.test(feature)),
  }));
}

export function backendCopy() {
  const probe = adapterProbe();
  return {
    ...probe,
    title: 'CDN policy inventory',
    detail: probe.detail,
  };
}

export function meterCopy() {
  return {
    cacheHitRate: null as number | null,
    pops: null as number | null,
    bandwidthBytes: null as number | null,
    detail: 'Cache hit rate, PoP coverage, and bandwidth are not published on this desk.',
  };
}

export function honestyCopy() {
  return 'This desk is account policy inventory. It does not provide Cloudflare or CloudFront parity, a live global CDN, cache hit rates, or a PoP map.';
}

export function mapPolicy(row: {
  id?: unknown;
  name?: unknown;
  domain?: unknown;
  origin_url?: unknown;
  cache_ttl_seconds?: unknown;
  status?: unknown;
  provider?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}): CdnPolicyView {
  const status = inventoryStatus(row.status);
  const ttl = Number(row.cache_ttl_seconds);
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    domain: row.domain ? String(row.domain) : null,
    originUrl: row.origin_url ? String(row.origin_url) : null,
    cacheTtlSeconds: Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_CACHE_TTL,
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(),
    provider: String(row.provider || 'manual'),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
    cacheHitRate: null,
    pops: null,
    bandwidthBytes: null,
  };
}
