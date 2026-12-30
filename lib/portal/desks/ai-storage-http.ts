import { apiErrorMessage } from '@/lib/portal/desk-contract';

export type DeskJsonResult = {
  ok: boolean;
  status: number;
  json: unknown;
  error: string | null;
};

export type CatalogResource = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision?: number;
  created_at?: string;
  updated_at?: string;
};

export type CatalogEvent = {
  id?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

export type GatewayPending = {
  status: string;
  intentId?: string;
  confirmationToken?: string;
};

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object').map((item) => asRecord(item));
}

export function dataOf(payload: unknown): Record<string, unknown> {
  const root = asRecord(payload);
  const data = root.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return asRecord(data);
  return root;
}

export function text(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const next = String(value).trim();
  return next || fallback;
}

export function metaText(metadata: Record<string, unknown> | undefined, key: string, fallback = ''): string {
  if (!metadata) return fallback;
  return text(metadata[key], fallback);
}

export function matchesQuery(haystack: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return haystack.toLowerCase().includes(q);
}

export function formatWhen(value: unknown): string {
  const raw = text(value);
  if (!raw) return '—';
  return raw.slice(0, 19).replace('T', ' ');
}

export function publicObjectPath(bucket: string, key: string): string {
  const encodedKey = key
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `/s/${encodeURIComponent(bucket)}/${encodedKey}`;
}

export function honestStorageCopy(title: string, detail: string): { title: string; detail: string } {
  const blob = `${title} ${detail}`;
  if (/s3/i.test(blob)) {
    return {
      title: 'Object store on this deployment',
      detail:
        'Object bytes are stored for this account. Authenticated downloads stay on this desk. Public objects answer at /s/<bucket>/<key>.',
    };
  }
  return {
    title: title || 'Platform file store',
    detail:
      detail ||
      'Object bytes are stored on this deployment’s file store. Public objects answer at /s/<bucket>/<key>.',
  };
}

export function rewriteAdapterError(message: string): string {
  if (/s3/i.test(message)) {
    return 'Optional object-store adapter keys are issued only after that adapter answers a probe. Use portal upload for objects on this account.';
  }
  return message;
}

export function gatewayPending(json: unknown): GatewayPending | null {
  const data = dataOf(json);
  const nested = asRecord(data.gateway);
  const candidate = text(data.status) ? data : nested;
  const status = text(candidate.status);
  if (!status || status === 'executed') return null;
  return {
    status,
    intentId: text(candidate.intentId) || undefined,
  };
}

export async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

export async function getJson(path: string, fallback = 'This desk could not be loaded.'): Promise<DeskJsonResult> {
  const res = await fetch(path, { cache: 'no-store', credentials: 'include' });
  const json = await readJson(res);
  return {
    ok: res.ok,
    status: res.status,
    json,
    error: res.ok ? null : apiErrorMessage(json, fallback),
  };
}

export async function sendJson(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>,
  fallback = 'The desk action was not saved.',
): Promise<DeskJsonResult> {
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await readJson(res);
  const pending = gatewayPending(json);
  if (pending) {
    return {
      ok: false,
      status: res.status,
      json,
      error: 'This action requires confirmation on the main desk.',
    };
  }
  return {
    ok: res.ok,
    status: res.status,
    json,
    error: res.ok ? null : apiErrorMessage(json, fallback),
  };
}

export async function sendForm(path: string, form: FormData, fallback = 'The upload was not saved.'): Promise<DeskJsonResult> {
  const res = await fetch(path, { method: 'POST', credentials: 'include', body: form });
  const json = await readJson(res);
  return {
    ok: res.ok,
    status: res.status,
    json,
    error: res.ok ? null : apiErrorMessage(json, fallback),
  };
}

function mapCatalogRow(item: unknown, index: number): CatalogResource {
  const row = asRecord(item);
  const metadata = asRecord(row.metadata);
  if ('value' in metadata) delete metadata.value;
  return {
    id: text(row.id, String(index)),
    kind: text(row.kind),
    name: text(row.name, 'record'),
    status: text(row.status, 'recorded'),
    environment: row.environment ? String(row.environment) : null,
    metadata,
    revision: typeof row.revision === 'number' ? row.revision : undefined,
    created_at: text(row.created_at) || undefined,
    updated_at: text(row.updated_at) || undefined,
  };
}

export async function listCatalog(kind: string): Promise<{ rows: CatalogResource[]; error: string | null }> {
  const result = await getJson(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`);
  if (!result.ok) return { rows: [], error: result.error };
  const resources = dataOf(result.json).resources;
  const rows = Array.isArray(resources) ? resources.map(mapCatalogRow) : [];
  return { rows, error: null };
}

export async function createCatalog(input: {
  kind: string;
  name: string;
  environment?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ row: CatalogResource | null; error: string | null }> {
  const result = await sendJson('/api/portal/catalog', 'POST', {
    kind: input.kind,
    name: input.name,
    environment: input.environment || '',
    metadata: input.metadata || {},
  });
  if (!result.ok) return { row: null, error: result.error || 'The record was not saved.' };
  const resource = dataOf(result.json).resource;
  return { row: resource ? mapCatalogRow(resource, 0) : null, error: null };
}

export async function catalogAction(
  kind: string,
  id: string,
  action: string,
  payload?: Record<string, unknown>,
): Promise<{ row: CatalogResource | null; events: CatalogEvent[]; error: string | null }> {
  const result = await sendJson('/api/portal/catalog', 'POST', {
    kind,
    id,
    action,
    payload: payload || {},
  });
  if (!result.ok) return { row: null, events: [], error: result.error || 'The desk action was not saved.' };
  const data = dataOf(result.json);
  const events = Array.isArray(data.events) ? (data.events as CatalogEvent[]) : [];
  return {
    row: data.resource ? mapCatalogRow(data.resource, 0) : null,
    events,
    error: null,
  };
}

export async function deleteCatalog(id: string): Promise<{ error: string | null }> {
  const result = await sendJson(`/api/portal/catalog?id=${encodeURIComponent(id)}`, 'DELETE');
  return { error: result.ok ? null : result.error || 'The record was not deleted.' };
}

export async function saveCatalogFields(
  kind: string,
  id: string,
  fields: Record<string, string>,
): Promise<{ error: string | null }> {
  for (const [key, value] of Object.entries(fields)) {
    if (!key || key === 'value') continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    const result = await catalogAction(kind, id, 'settings', { key, value: trimmed });
    if (result.error) return { error: result.error };
  }
  return { error: null };
}

export type AiGatewayProbe = {
  operational: boolean;
  status: string;
  title: string;
  detail: string;
  models: string[];
  playgroundAvailable: boolean;
  playgroundDetail: string;
  latencyMs: number | null;
};

export async function loadAiGatewayProbe(): Promise<{ probe: AiGatewayProbe | null; error: string | null }> {
  const result = await getJson('/api/cloud/ai-gateway', 'The AI gateway probe could not be loaded.');
  if (!result.ok) return { probe: null, error: result.error };
  const data = dataOf(result.json);
  const runtime = asRecord(data.runtime);
  const playground = asRecord(data.playground);
  const models = Array.isArray(data.models) ? data.models.map((item) => String(item)).filter(Boolean) : [];
  const operational = Boolean(runtime.operational) && models.length > 0;
  return {
    probe: {
      operational,
      status: text(runtime.status, operational ? 'operational' : 'unavailable'),
      title: text(runtime.title, operational ? 'Gateway runtime answered' : 'Gateway probe has not succeeded'),
      detail: text(runtime.detail, 'Completions stay closed until the gateway probe succeeds.'),
      models,
      playgroundAvailable: Boolean(playground.available) && operational,
      playgroundDetail: text(playground.detail, 'Playground stays closed until the gateway probe succeeds.'),
      latencyMs: typeof runtime.latencyMs === 'number' ? runtime.latencyMs : null,
    },
    error: null,
  };
}

export function redactSecretMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const next = { ...metadata };
  delete next.value;
  delete next.secret;
  delete next.plaintext;
  return next;
}

export type AiStorageCapabilities = {
  d1: { engine: string; isolated: boolean };
  vectorize: { search: string };
  hyperdrive: { originStored: boolean; poolLatency: number | null; poolConnected: boolean };
  images: { transform: boolean; reason: string; engine?: string; version?: string | null };
  stream: { playback: boolean; reason: string };
  secrets: { writeOnly: boolean; hash: string };
  artifacts: { storage: boolean; buckets: { id: string; name: string }[]; detail: string };
};

export async function loadAiStorageCapabilities(): Promise<{
  capabilities: AiStorageCapabilities | null;
  error: string | null;
}> {
  const result = await getJson('/api/portal/ai-storage-runtime', 'Runtime capabilities could not be loaded.');
  if (!result.ok) return { capabilities: null, error: result.error };
  const caps = asRecord(dataOf(result.json).capabilities);
  return {
    capabilities: {
      d1: { engine: text(asRecord(caps.d1).engine, 'sqlite-memory'), isolated: Boolean(asRecord(caps.d1).isolated) },
      vectorize: { search: text(asRecord(caps.vectorize).search, 'brute-force') },
      hyperdrive: {
        originStored: true,
        poolLatency: typeof asRecord(caps.hyperdrive).poolLatency === 'number' ? Number(asRecord(caps.hyperdrive).poolLatency) : null,
        poolConnected: Boolean(asRecord(caps.hyperdrive).poolConnected),
      },
      images: {
        transform: Boolean(asRecord(caps.images).transform),
        reason: text(asRecord(caps.images).reason, 'The image transform runtime has not answered.'),
        engine: text(asRecord(caps.images).engine) || undefined,
        version: asRecord(caps.images).version == null ? null : text(asRecord(caps.images).version) || null,
      },
      stream: {
        playback: Boolean(asRecord(caps.stream).playback),
        reason: text(asRecord(caps.stream).reason, 'No stream playback backend is attached.'),
      },
      secrets: { writeOnly: true, hash: text(asRecord(caps.secrets).hash, 'sha256') },
      artifacts: {
        storage: Boolean(asRecord(caps.artifacts).storage),
        buckets: asList(asRecord(caps.artifacts).buckets).map((row) => ({ id: text(row.id), name: text(row.name) })),
        detail: text(asRecord(caps.artifacts).detail, 'Artifacts stay catalog-only until object storage answers.'),
      },
    },
    error: null,
  };
}

export async function aiStorageRuntimeGet(
  product: string,
  id?: string,
): Promise<DeskJsonResult> {
  const params = new URLSearchParams({ product });
  if (id) params.set('id', id);
  return getJson(`/api/portal/ai-storage-runtime?${params.toString()}`, 'This runtime could not be loaded.');
}

export async function aiStorageRuntimePost(
  body: Record<string, unknown>,
  fallback = 'The runtime action was not saved.',
): Promise<DeskJsonResult> {
  return sendJson('/api/portal/ai-storage-runtime', 'POST', body, fallback);
}
