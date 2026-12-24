/**
 * Staff AI providers operator helpers — inventory mapping only.
 * Never returns full provider keys, LiteLLM master keys, GPU fleets,
 * cache-savings claims, or invented public AI hostnames.
 */

import { runtimeCopy, type RuntimeCopy } from '@/lib/ai/gatewayDesk';
import type { LiteLLMProbeResult } from '@/lib/ai/litellmConfig';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SECRET_KEYS =
  /secret|password|token|credential|access_key|master_key|key_hash|authorization|api_key$/i;

export const AI_PROVIDER_STATUSES = [
  'operational',
  'active',
  'degraded',
  'maintenance',
  'suspended',
  'unavailable',
] as const;

export type AiProviderStatus = (typeof AI_PROVIDER_STATUSES)[number];

const STATUS_SET = new Set<string>(AI_PROVIDER_STATUSES);

export type AdminAiProvider = {
  id: string;
  tenantId: string;
  tenantScoped: boolean;
  ownerEmail: string;
  ownerLabel: string;
  providerId: string;
  providerLabel: string;
  defaultModel: string;
  status: string;
  statusLabel: string;
  keyMasked: string;
  modelCount: number | null;
  spendLimitUsd: string | null;
  spendCurrentUsd: string | null;
  rateLimitTpm: string;
  rateLimitRpm: string;
  createdAt: string;
  updatedAt: string;
  runtimeStatus: RuntimeCopy['status'];
  runtimeStatusLabel: string;
};

type ProviderRow = {
  id?: unknown;
  tenant_id?: unknown;
  provider_id?: unknown;
  provider_name?: unknown;
  default_model?: unknown;
  status?: unknown;
  api_key_masked?: unknown;
  api_key?: unknown;
  model_count?: unknown;
  models_count?: unknown;
  models?: unknown;
  spend_limit_usd?: unknown;
  spend_current_usd?: unknown;
  rate_limit_tpm?: unknown;
  rate_limit_rpm?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

/** Explicit staff columns. Raw api_key / master-key fields stay out of the select. */
export const AI_PROVIDER_STAFF_SELECT =
  'id, tenant_id, provider_id, provider_name, default_model, status, api_key_masked, spend_limit_usd, spend_current_usd, rate_limit_tpm, rate_limit_rpm, created_at, updated_at';

export const AI_PROVIDERS_INVENTORY_LIMIT = 200;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function looksLikeFullProviderSecret(value: string): boolean {
  const text = String(value || '').trim();
  if (!text) return false;
  if (/[•*]/.test(text) && !/(?:sk-|vh_ai_)[A-Za-z0-9_-]{12,}/i.test(text)) return false;
  return (
    /(?:sk-|vh_ai_|Bearer\s+)[A-Za-z0-9_\-]{12,}/i.test(text) ||
    (/^[A-Za-z0-9_\-]{20,}$/.test(text) && !/[•*]/.test(text))
  );
}

export function maskProviderKey(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return 'Not stored';
  if (!looksLikeFullProviderSecret(value)) {
    return value.length > 32 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
  }
  if (value.length <= 8) return '••••';
  const prefix = value.startsWith('sk-')
    ? 'sk-'
    : value.startsWith('vh_ai_')
      ? 'vh_ai_'
      : value.slice(0, 4);
  return `${prefix}…${value.slice(-4)}`;
}

export function stripAiProviderSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  if ('api_key_masked' in out) {
    out.api_key_masked = maskProviderKey(out.api_key_masked);
  }
  return out as T;
}

export function staffSafeAiProviderRow(row: Record<string, unknown>): Record<string, unknown> {
  return stripAiProviderSecrets(row);
}

export function ownerLookupId(row: { tenant_id?: unknown }): string {
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function storedModelCount(row: ProviderRow): number | null {
  for (const key of ['model_count', 'models_count'] as const) {
    if (row[key] == null || row[key] === '') continue;
    const n = Number(row[key]);
    if (Number.isInteger(n) && n >= 0) return n;
  }
  if (Array.isArray(row.models)) return row.models.length;
  return null;
}

export function providerStatus(raw: unknown): string {
  const status = String(raw || '').trim().toLowerCase();
  return STATUS_SET.has(status) ? status : status || 'unknown';
}

export function providerStatusLabel(status: string): string {
  if (status === 'operational' || status === 'active') return 'Operational';
  if (status === 'degraded') return 'Degraded';
  if (status === 'maintenance' || status === 'suspended') return 'Paused';
  if (status === 'unavailable') return 'Unavailable';
  return status || 'Unknown';
}

export function staffAiProvidersBackendCopy(probe: LiteLLMProbeResult | null | undefined) {
  const runtime = runtimeCopy(probe);
  return {
    configured: runtime.configured,
    reachable: runtime.reachable,
    authenticated: runtime.authenticated,
    operational: runtime.operational,
    status: runtime.status,
    fleet: false as const,
    gpu: false as const,
    cacheSavings: false as const,
    title: runtime.title,
    detail: `${runtime.detail} This desk lists stored cloud_ai_providers rows. It does not invent a GPU fleet, cache savings, or a public AI hostname. Provider keys stay masked.`,
    latencyMs: runtime.latencyMs,
    probeModelSample: runtime.modelCount,
  };
}

export function staffAiProbePayload(probe: LiteLLMProbeResult | null | undefined) {
  const copy = staffAiProvidersBackendCopy(probe);
  return {
    status: copy.status,
    configured: copy.configured,
    reachable: copy.reachable,
    authenticated: copy.authenticated,
    operational: copy.operational,
    latencyMs: copy.latencyMs,
    probeModelSample: copy.probeModelSample,
    fleet: false,
    gpu: false,
    cacheSavings: false,
  };
}

export function aiProvidersInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No AI providers',
    hint: 'Empty is correct — nothing is simulated. Sync models after the LiteLLM probe succeeds.',
  };
}

function asMoney(value: unknown): string | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : String(value);
}

export function mapAdminAiProvider(
  row: ProviderRow,
  probe: LiteLLMProbeResult | null | undefined,
  ownerEmail: string,
): AdminAiProvider {
  const tenantId = String(row.tenant_id || '').trim();
  const tenantScoped = Boolean(tenantId) && tenantId !== 'platform';
  const status = providerStatus(row.status);
  const runtime = staffAiProvidersBackendCopy(probe);
  const storedMask = row.api_key_masked ?? row.api_key ?? '';
  const resolvedEmail = tenantScoped ? ownerEmail || '' : '';
  return {
    id: String(row.id || ''),
    tenantId,
    tenantScoped,
    ownerEmail: resolvedEmail,
    ownerLabel: tenantScoped ? resolvedEmail || 'Email unavailable' : 'Platform inventory',
    providerId: String(row.provider_id || ''),
    providerLabel: String(row.provider_name || row.provider_id || 'Unnamed provider'),
    defaultModel: String(row.default_model || ''),
    status,
    statusLabel: providerStatusLabel(status),
    keyMasked: maskProviderKey(storedMask),
    modelCount: storedModelCount(row),
    spendLimitUsd: asMoney(row.spend_limit_usd),
    spendCurrentUsd: asMoney(row.spend_current_usd),
    rateLimitTpm: String(row.rate_limit_tpm || ''),
    rateLimitRpm: String(row.rate_limit_rpm || ''),
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    runtimeStatus: runtime.status,
    runtimeStatusLabel: runtime.title,
  };
}

export function providerMatchesQuery(provider: AdminAiProvider, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    provider.providerLabel,
    provider.providerId,
    provider.id,
    provider.tenantId,
    provider.ownerEmail,
    provider.ownerLabel,
    provider.defaultModel,
    provider.status,
    provider.statusLabel,
    provider.keyMasked,
    provider.runtimeStatus,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeAiProviders(providers: AdminAiProvider[]) {
  return {
    providers: providers.length,
    operational: providers.filter((item) => item.status === 'operational' || item.status === 'active').length,
    paused: providers.filter((item) => item.status === 'maintenance' || item.status === 'suspended').length,
    tenantScoped: providers.filter((item) => item.tenantScoped).length,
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
    /(?:sk-|vh_ai_)[A-Za-z0-9_-]{12,}/i.test(text) ||
    /"api_key"\s*:|"master_key"\s*:|"litellm_master_key"\s*:|"suggestedMasterKey"\s*:/i.test(text)
  );
}
