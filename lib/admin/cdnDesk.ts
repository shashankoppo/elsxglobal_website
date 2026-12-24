/**
 * Staff VaultCDN operator helpers — inventory mapping only.
 * Never dumps metadata, invents cache hits, or claims a live edge push or PoP map.
 */

import {
  DEFAULT_CACHE_TTL,
  adapterProbe,
  honestyCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  meterCopy,
  runtimeStatusLabel,
  type CdnInventoryStatus,
} from '@/lib/cdn/inventory';

export type CdnAdapterProbe = ReturnType<typeof adapterProbe>;

export type AdminCdnPolicy = {
  id: string;
  name: string;
  domain: string | null;
  originUrl: string | null;
  cacheTtlSeconds: number;
  cacheTtlLabel: string;
  status: CdnInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  adapterStatusLabel: string;
  provider: string;
  externalId: string | null;
  orgId: string | null;
  createdAt: string;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  cacheHitRate: null;
  pops: null;
  bandwidthBytes: null;
};

type PolicyRow = {
  id?: unknown;
  user_id?: unknown;
  org_id?: unknown;
  name?: unknown;
  domain?: unknown;
  origin_url?: unknown;
  cache_ttl_seconds?: unknown;
  status?: unknown;
  provider?: unknown;
  external_id?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|hash|metadata/i;

/** Explicit staff columns. Metadata jsonb and credential-like fields stay out. */
export const CDN_STAFF_SELECT =
  'id, user_id, org_id, name, domain, origin_url, cache_ttl_seconds, status, provider, external_id, created_at, updated_at';

export const CDN_INVENTORY_LIMIT = 200;

export function stripCdnSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown; org_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const orgId = String(row.org_id || '').trim();
  return isUuid(orgId) ? orgId : '';
}

export function cacheTtlLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return `Stored default ${DEFAULT_CACHE_TTL}s`;
  if (seconds % 3600 === 0) return `${seconds}s (${seconds / 3600}h stored)`;
  if (seconds % 60 === 0) return `${seconds}s (${seconds / 60}m stored)`;
  return `${seconds}s stored`;
}

export function adapterStatusLabel(): string {
  return runtimeStatusLabel();
}

export function staffCdnBackendCopy() {
  const probe = adapterProbe();
  return {
    configured: probe.configured,
    reachable: probe.reachable,
    fleet: false as const,
    cacheHits: false as const,
    popMap: false as const,
    title: 'CDN adapter is not attached',
    detail:
      'Staff inventory lists stored customer policies across accounts. Cache TTL values are inventory fields. The edge-cdn connector is still later, so this desk does not push to a live CDN, publish cache hit rates, or draw a PoP map.',
    honesty: honestyCopy(),
    meters: meterCopy(),
  };
}

export function cdnInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No CDN policies',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function mapAdminCdnPolicy(row: PolicyRow, ownerEmail: string): AdminCdnPolicy {
  const status = inventoryStatus(row.status);
  const ttl = Number(row.cache_ttl_seconds);
  const cacheTtlSeconds = Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_CACHE_TTL;
  const tenantId = String(row.user_id || '');
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    domain: row.domain ? String(row.domain) : null,
    originUrl: row.origin_url ? String(row.origin_url) : null,
    cacheTtlSeconds,
    cacheTtlLabel: cacheTtlLabel(cacheTtlSeconds),
    status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(),
    adapterStatusLabel: adapterStatusLabel(),
    provider: String(row.provider || 'manual'),
    externalId: row.external_id ? String(row.external_id) : null,
    orgId: row.org_id ? String(row.org_id) : null,
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    tenantId,
    ownerEmail: ownerEmail || '',
    cacheHitRate: null,
    pops: null,
    bandwidthBytes: null,
  };
}

export function policyMatchesQuery(policy: AdminCdnPolicy, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    policy.name,
    policy.id,
    policy.tenantId,
    policy.ownerEmail,
    policy.domain || '',
    policy.originUrl || '',
    policy.status,
    policy.inventoryStatusLabel,
    policy.adapterStatusLabel,
    policy.provider,
    String(policy.cacheTtlSeconds),
    policy.orgId || '',
    policy.externalId || '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizePolicies(policies: AdminCdnPolicy[]) {
  return {
    policies: policies.length,
    draft: policies.filter((item) => item.status === 'draft').length,
    disabled: policies.filter((item) => item.status === 'disabled').length,
    storedTtl: policies.length
      ? Math.round(policies.reduce((sum, item) => sum + item.cacheTtlSeconds, 0) / policies.length)
      : null,
    cacheHitRate: null as null,
    pops: null as null,
    bandwidthBytes: null as null,
  };
}

export function staffSafeCdnRow(row: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripCdnSecrets(row);
  delete cleaned.metadata;
  return cleaned;
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
