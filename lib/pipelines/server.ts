import { createHash } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { asRecord, asText, sanitizeCatalogName } from '@/lib/catalog/names';
import {
  createCatalogResource,
  deleteCatalogResource,
  listCatalogResources,
} from '@/lib/catalog/runtime';
import { emitDeskEvent } from '@/lib/bus/emit';
import { MAX_LIST_KEYS, isExpired, remainingTtlSeconds, sanitizeKvKey, sanitizeKvValue, utf8Bytes } from '@/lib/kv/keys';
import { redisKvGet, redisKvPut, redisKvReady } from '@/lib/kv/redisKv';
import {
  PIPELINE_HONESTY,
  PIPELINE_KIND,
  type PipelineDeskPayload,
  type PipelineEvent,
  type PipelineProvider,
  type PipelineRecord,
  type PipelineStore,
  type PipelineStoreKind,
} from '@/lib/pipelines/types';
import { callerMayOperateCloudOwner, listCloudDeskOwnerIds } from '@/lib/portal/cloudDeskAccess';
import { MAX_OBJECT_BYTES, sanitizeObjectKey } from '@/lib/storage/objectKeys';
import { getStoredObject, putStoredObject } from '@/lib/storage/objectStore';
import { nextRevision } from '@/lib/sync/crdt';

type Client = SupabaseClient;

const RESOURCE_SELECT = 'id, kind, name, status, environment, metadata, revision, created_at, updated_at';
const MAX_OBJECT_COPY = 200;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Fail = { error: string; status: 400 | 403 | 404 | 409 | 503; copied?: number; detail?: string };
type OkRun = { copied: number; bytes: number; detail: string; resource: PipelineRecord };

function isStoreKind(value: string): value is PipelineStoreKind {
  return value === 'kv' || value === 'storage';
}

function parseStoreKind(raw: unknown): PipelineStoreKind | null {
  const value = asText(raw, 20).toLowerCase();
  return isStoreKind(value) ? value : null;
}

function metaNumber(metadata: Record<string, unknown>, key: string): number | null {
  const value = metadata[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function mapPipeline(row: {
  id: string;
  name: string;
  status: string;
  metadata?: unknown;
  created_at?: string;
  updated_at?: string;
}): PipelineRecord {
  const metadata = asRecord(row.metadata);
  const sourceType = parseStoreKind(metadata.sourceType) || 'kv';
  const sinkType = parseStoreKind(metadata.sinkType) || 'kv';
  return {
    id: String(row.id),
    name: String(row.name || 'pipeline'),
    status: String(row.status || 'recorded'),
    sourceType,
    source: asText(metadata.source, 120),
    sinkType,
    sink: asText(metadata.sink, 120),
    lastRunAt: asText(metadata.lastRunAt, 40) || null,
    lastCopied: metaNumber(metadata, 'lastCopied'),
    lastBytes: metaNumber(metadata, 'lastBytes'),
    lastError: asText(metadata.lastError, 300) || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function providerCopy(kvOk: boolean, storageOk: boolean): PipelineProvider {
  const connected = kvOk || storageOk;
  if (!connected) {
    return {
      connected: false,
      name: 'Account KV and object stores',
      detail:
        'Key-value and object inventory could not be read on this deployment. Pipeline records still save. A run fails until those stores answer.',
    };
  }
  const missing: string[] = [];
  if (!kvOk) missing.push('KV');
  if (!storageOk) missing.push('object storage');
  return {
    connected: true,
    name: 'Account KV and object stores',
    detail: missing.length
      ? `${PIPELINE_HONESTY} ${missing.join(' and ')} inventory did not answer on this load.`
      : PIPELINE_HONESTY,
  };
}

export async function listPipelineStores(
  supabase: Client,
  userId: string,
): Promise<{
  kv: PipelineStore[];
  buckets: PipelineStore[];
  kvOk: boolean;
  storageOk: boolean;
}> {
  const ownerIds = await listCloudDeskOwnerIds(supabase, userId);
  const kv: PipelineStore[] = [];
  const buckets: PipelineStore[] = [];
  let kvOk = true;
  let storageOk = true;

  const kvResult = await supabase
    .from('cloud_kv_namespaces')
    .select('id, user_id, name')
    .in('user_id', ownerIds)
    .order('name', { ascending: true });
  if (kvResult.error) {
    kvOk = false;
  } else {
    const namespaces = kvResult.data || [];
    const ids = namespaces.map((row) => String(row.id));
    const counts = new Map<string, number>();
    if (ids.length > 0) {
      const entries = await supabase.from('cloud_kv_entries').select('namespace_id, expires_at').in('namespace_id', ids);
      if (entries.error) {
        kvOk = false;
      } else {
        for (const row of entries.data || []) {
          if (isExpired(row.expires_at)) continue;
          const id = String(row.namespace_id);
          counts.set(id, (counts.get(id) || 0) + 1);
        }
      }
    }
    if (kvOk) {
      for (const row of namespaces) {
        kv.push({
          id: String(row.id),
          name: String(row.name),
          kind: 'kv',
          ownerId: String(row.user_id),
          itemCount: counts.get(String(row.id)) ?? 0,
        });
      }
    }
  }

  const storageResult = await supabase
    .from('cloud_storage_buckets')
    .select('id, tenant_id, name, object_count, status')
    .in('tenant_id', ownerIds)
    .order('name', { ascending: true });
  if (storageResult.error) {
    storageOk = false;
  } else {
    for (const row of storageResult.data || []) {
      buckets.push({
        id: String(row.id),
        name: String(row.name),
        kind: 'storage',
        ownerId: String(row.tenant_id),
        itemCount: typeof row.object_count === 'number' ? row.object_count : Number(row.object_count || 0) || 0,
      });
    }
  }

  return { kv, buckets, kvOk, storageOk };
}

export async function listPipelines(supabase: Client, userId: string): Promise<{ rows: PipelineRecord[]; error: string | null }> {
  const { data, error } = await listCatalogResources(supabase, userId, PIPELINE_KIND);
  if (error) return { rows: [], error: 'Pipelines could not be loaded.' };
  return { rows: (data || []).map(mapPipeline), error: null };
}

export async function listPipelineEvents(
  supabase: Client,
  userId: string,
  resourceId?: string,
): Promise<PipelineEvent[]> {
  let query = supabase
    .from('cloud_catalog_events')
    .select('id, action, outcome, detail, created_at')
    .eq('user_id', userId)
    .eq('kind', PIPELINE_KIND)
    .order('created_at', { ascending: false })
    .limit(50);
  if (resourceId) query = query.eq('resource_id', resourceId);
  const { data } = await query;
  return (data || []) as PipelineEvent[];
}

export async function loadPipelineDesk(
  supabase: Client,
  userId: string,
  selectedId?: string,
): Promise<{ desk: PipelineDeskPayload; error: string | null }> {
  const [listed, stores] = await Promise.all([
    listPipelines(supabase, userId),
    listPipelineStores(supabase, userId),
  ]);
  const selected = selectedId ? listed.rows.find((row) => row.id === selectedId) : listed.rows[0];
  const events = selected ? await listPipelineEvents(supabase, userId, selected.id) : [];
  return {
    desk: {
      pipelines: listed.rows,
      stores: { kv: stores.kv, buckets: stores.buckets },
      meters: {
        pipelines: listed.error ? null : listed.rows.length,
        kvNamespaces: stores.kvOk ? stores.kv.length : null,
        buckets: stores.storageOk ? stores.buckets.length : null,
        lastCopied: selected?.lastCopied ?? null,
      },
      provider: providerCopy(stores.kvOk, stores.storageOk),
      events,
    },
    error: listed.error,
  };
}

async function writeEvent(
  supabase: Client,
  userId: string,
  resourceId: string,
  action: string,
  outcome: string,
  detail: string,
) {
  await supabase.from('cloud_catalog_events').insert({
    user_id: userId,
    resource_id: resourceId,
    kind: PIPELINE_KIND,
    action,
    outcome,
    detail: detail.slice(0, 300),
  });
}

export async function createPipeline(
  supabase: Client,
  userId: string,
  input: { name: string; sourceType: unknown; source: unknown; sinkType: unknown; sink: unknown },
): Promise<{ resource: PipelineRecord } | Fail> {
  const name = sanitizeCatalogName(input.name);
  if (!name) return { error: 'Name must be 2–63 characters of letters, numbers, or hyphens.', status: 400 };
  const sourceType = parseStoreKind(input.sourceType);
  const sinkType = parseStoreKind(input.sinkType);
  const source = asText(input.source, 120);
  const sink = asText(input.sink, 120);
  if (!sourceType || !sinkType) return { error: 'Choose a KV namespace or a storage bucket for source and sink.', status: 400 };
  if (!source || !sink) return { error: 'Source and sink names are required.', status: 400 };
  if (sourceType === sinkType && source === sink) {
    return { error: 'Source and sink must be two different stores.', status: 400 };
  }
  const created = await createCatalogResource(supabase, userId, {
    kind: PIPELINE_KIND,
    name,
    metadata: { sourceType, source, sinkType, sink },
  });
  if ('error' in created && created.error) {
    return { error: created.error, status: created.status === 409 ? 409 : created.status === 400 ? 400 : 503 };
  }
  if (!('resource' in created) || !created.resource) return { error: 'The pipeline was not saved.', status: 503 };
  return { resource: mapPipeline(created.resource) };
}

export async function savePipelineSettings(
  supabase: Client,
  userId: string,
  input: { id: string; sourceType: unknown; source: unknown; sinkType: unknown; sink: unknown },
): Promise<{ resource: PipelineRecord } | Fail> {
  if (!UUID_RE.test(input.id)) return { error: 'Pipeline id is required.', status: 400 };
  const sourceType = parseStoreKind(input.sourceType);
  const sinkType = parseStoreKind(input.sinkType);
  const source = asText(input.source, 120);
  const sink = asText(input.sink, 120);
  if (!sourceType || !sinkType) return { error: 'Choose a KV namespace or a storage bucket for source and sink.', status: 400 };
  if (!source || !sink) return { error: 'Source and sink names are required.', status: 400 };
  if (sourceType === sinkType && source === sink) {
    return { error: 'Source and sink must be two different stores.', status: 400 };
  }
  const { data: current, error } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('id', input.id)
    .eq('user_id', userId)
    .eq('kind', PIPELINE_KIND)
    .maybeSingle();
  if (error) return { error: 'The pipeline could not be read.', status: 503 };
  if (!current) return { error: 'That pipeline is not on this desk.', status: 404 };
  const metadata = {
    ...asRecord(current.metadata),
    sourceType,
    source,
    sinkType,
    sink,
  };
  const revision = nextRevision(Number(current.revision) || 1);
  const { data, error: writeError } = await supabase
    .from('cloud_catalog_resources')
    .update({ metadata, revision, actor_id: userId, updated_at: new Date().toISOString() })
    .eq('id', current.id)
    .eq('user_id', userId)
    .select(RESOURCE_SELECT)
    .maybeSingle();
  if (writeError || !data) return { error: 'Pipeline settings were not saved.', status: 503 };
  await writeEvent(supabase, userId, current.id, 'settings', 'saved', `${sourceType}:${source} -> ${sinkType}:${sink}`);
  await emitDeskEvent({
    channel: 'desk.pipelines',
    eventType: 'desk.pipelines.settings',
    userId,
    recordId: current.id,
    payload: { kind: PIPELINE_KIND, revision },
  });
  return { resource: mapPipeline(data) };
}

export async function removePipeline(supabase: Client, userId: string, id: string): Promise<{ deleted: true } | Fail> {
  if (!UUID_RE.test(id)) return { error: 'Pipeline id is required.', status: 400 };
  const { data } = await supabase
    .from('cloud_catalog_resources')
    .select('id, kind')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (!data || String(data.kind) !== PIPELINE_KIND) return { error: 'That pipeline is not on this desk.', status: 404 };
  const result = await deleteCatalogResource(supabase, userId, id);
  if ('error' in result && result.error) return { error: 'The pipeline was not deleted.', status: 503 };
  return { deleted: true };
}

function findStore(stores: PipelineStore[], nameOrId: string): PipelineStore | null {
  const needle = nameOrId.trim();
  return stores.find((row) => row.id === needle || row.name === needle) || null;
}

async function persistRunResult(
  supabase: Client,
  userId: string,
  current: { id: string; revision?: number | null; metadata?: unknown; status?: string },
  patch: Record<string, unknown>,
  status: string,
  action: string,
  outcome: string,
  detail: string,
): Promise<PipelineRecord | null> {
  const metadata = { ...asRecord(current.metadata), ...patch };
  const revision = nextRevision(Number(current.revision) || 1);
  const { data } = await supabase
    .from('cloud_catalog_resources')
    .update({
      metadata,
      status,
      revision,
      actor_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', current.id)
    .eq('user_id', userId)
    .select(RESOURCE_SELECT)
    .maybeSingle();
  await writeEvent(supabase, userId, current.id, action, outcome, detail);
  await emitDeskEvent({
    channel: 'desk.pipelines',
    eventType: `desk.pipelines.${action}`,
    userId,
    recordId: current.id,
    payload: { kind: PIPELINE_KIND, revision, copied: patch.lastCopied ?? null },
  });
  return data ? mapPipeline(data) : null;
}

type CopyItem = { key: string; value?: string; expiresAt?: string | null; objectKey?: string; contentType?: string };

async function readKvItems(
  supabase: Client,
  namespace: PipelineStore,
): Promise<{ items: CopyItem[]; truncated: boolean } | Fail> {
  const { data, error } = await supabase
    .from('cloud_kv_entries')
    .select('key, value, expires_at')
    .eq('namespace_id', namespace.id)
    .order('key', { ascending: true })
    .limit(MAX_LIST_KEYS + 1);
  if (error) return { error: 'Source KV keys could not be read.', status: 503 };
  const rows = data || [];
  const truncated = rows.length > MAX_LIST_KEYS;
  const redisReady = await redisKvReady();
  const items: CopyItem[] = [];
  for (const row of rows.slice(0, MAX_LIST_KEYS)) {
    if (isExpired(row.expires_at)) continue;
    const key = sanitizeKvKey(String(row.key || ''));
    if (!key) continue;
    let value = String(row.value ?? '');
    if (redisReady) {
      const redisValue = await redisKvGet(namespace.id, key);
      if (redisValue !== null) value = redisValue;
    }
    const safe = sanitizeKvValue(value);
    if (safe === null) {
      return { error: `Source key '${key}' is empty or larger than 64 KB.`, status: 400 };
    }
    items.push({ key, value: safe, expiresAt: row.expires_at || null });
  }
  return { items, truncated };
}

async function readStorageItems(
  supabase: Client,
  bucket: PipelineStore,
): Promise<{ items: CopyItem[]; truncated: boolean } | Fail> {
  const { data, error } = await supabase
    .from('cloud_storage_objects')
    .select('object_key, content_type, size_bytes')
    .eq('bucket_id', bucket.id)
    .order('object_key', { ascending: true })
    .limit(MAX_OBJECT_COPY + 1);
  if (error) return { error: 'Source objects could not be read.', status: 503 };
  const rows = data || [];
  const truncated = rows.length > MAX_OBJECT_COPY;
  const items: CopyItem[] = [];
  for (const row of rows.slice(0, MAX_OBJECT_COPY)) {
    const objectKey = sanitizeObjectKey(String(row.object_key || ''));
    if (!objectKey) {
      return { error: `Source object key '${String(row.object_key || '')}' cannot be copied.`, status: 400 };
    }
    const size = Number(row.size_bytes || 0);
    if (size > MAX_OBJECT_BYTES) {
      return { error: `Source object '${objectKey}' is larger than the copy limit.`, status: 400 };
    }
    items.push({
      key: objectKey,
      objectKey,
      contentType: String(row.content_type || 'application/octet-stream'),
    });
  }
  return { items, truncated };
}

async function writeKvItem(
  supabase: Client,
  sink: PipelineStore,
  key: string,
  value: string,
  expiresAt?: string | null,
): Promise<Fail | null> {
  const safeKey = sanitizeKvKey(key);
  const safeValue = sanitizeKvValue(value);
  if (!safeKey) return { error: `Sink key '${key}' is not a valid KV key.`, status: 400 };
  if (safeValue === null) return { error: `Value for '${safeKey}' is empty or larger than 64 KB.`, status: 400 };
  const { error } = await supabase.from('cloud_kv_entries').upsert(
    {
      namespace_id: sink.id,
      user_id: sink.ownerId,
      key: safeKey,
      value: safeValue,
      expires_at: expiresAt || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'namespace_id,key' },
  );
  if (error) return { error: `The sink namespace could not store key '${safeKey}'.`, status: 503 };
  if (await redisKvReady()) {
    const ttl = remainingTtlSeconds(expiresAt);
    await redisKvPut(sink.id, safeKey, safeValue, ttl && ttl > 0 ? ttl : null);
  }
  return null;
}

async function writeStorageItem(
  supabase: Client,
  sink: PipelineStore,
  objectKey: string,
  body: Buffer,
  contentType: string,
): Promise<Fail | null> {
  const safeKey = sanitizeObjectKey(objectKey);
  if (!safeKey) return { error: `Sink object key '${objectKey}' is not valid.`, status: 400 };
  if (body.length > MAX_OBJECT_BYTES) return { error: `Object '${safeKey}' is larger than the copy limit.`, status: 400 };
  const stored = await putStoredObject({
    supabase,
    tenantId: sink.ownerId,
    bucketName: sink.name,
    objectKey: safeKey,
    body,
    contentType,
  });
  if (!stored.ok) return { error: `The sink bucket could not store '${safeKey}'. ${stored.message}`, status: 503 };
  const etag = createHash('md5').update(body).digest('hex');
  const { error } = await supabase.from('cloud_storage_objects').upsert(
    {
      bucket_id: sink.id,
      tenant_id: sink.ownerId,
      object_key: safeKey,
      size_bytes: body.length,
      content_type: contentType,
      etag,
      storage_class: 'standard',
      uploaded_at: new Date().toISOString(),
    },
    { onConflict: 'bucket_id,object_key' },
  );
  if (error) return { error: `Object metadata for '${safeKey}' was not saved on the sink bucket.`, status: 503 };
  return null;
}

async function refreshBucketTotals(supabase: Client, bucket: PipelineStore) {
  const { data } = await supabase.from('cloud_storage_objects').select('size_bytes').eq('bucket_id', bucket.id);
  const rows = data || [];
  const sizeBytes = rows.reduce((sum, row) => sum + Number(row.size_bytes || 0), 0);
  await supabase
    .from('cloud_storage_buckets')
    .update({
      object_count: rows.length,
      size_bytes: sizeBytes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bucket.id)
    .eq('tenant_id', bucket.ownerId);
}

export async function runPipeline(supabase: Client, userId: string, id: string): Promise<OkRun | Fail> {
  if (!UUID_RE.test(id)) return { error: 'Pipeline id is required.', status: 400 };
  const { data: current, error } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('id', id)
    .eq('user_id', userId)
    .eq('kind', PIPELINE_KIND)
    .maybeSingle();
  if (error) return { error: 'The pipeline could not be read.', status: 503 };
  if (!current) return { error: 'That pipeline is not on this desk.', status: 404 };

  const pipeline = mapPipeline(current);
  const stores = await listPipelineStores(supabase, userId);
  const sourcePool = pipeline.sourceType === 'kv' ? stores.kv : stores.buckets;
  const sinkPool = pipeline.sinkType === 'kv' ? stores.kv : stores.buckets;
  const sourceOk = pipeline.sourceType === 'kv' ? stores.kvOk : stores.storageOk;
  const sinkOk = pipeline.sinkType === 'kv' ? stores.kvOk : stores.storageOk;

  const failRun = async (message: string, status: Fail['status'], copied = 0): Promise<Fail> => {
    await persistRunResult(
      supabase,
      userId,
      current,
      {
        lastRunAt: new Date().toISOString(),
        lastCopied: copied,
        lastBytes: 0,
        lastError: message,
      },
      'failed',
      'run',
      'failed',
      message,
    );
    return { error: message, status, copied, detail: message };
  };

  if (!sourceOk) return failRun('The source store inventory could not be read.', 503);
  if (!sinkOk) return failRun('The sink store inventory could not be read.', 503);

  const source = findStore(sourcePool, pipeline.source);
  const sink = findStore(sinkPool, pipeline.sink);
  if (!source) {
    return failRun(
      pipeline.sourceType === 'kv'
        ? `Source KV namespace '${pipeline.source}' is not on this account.`
        : `Source bucket '${pipeline.source}' is not on this account.`,
      404,
    );
  }
  if (!sink) {
    return failRun(
      pipeline.sinkType === 'kv'
        ? `Sink KV namespace '${pipeline.sink}' cannot be reached on this account.`
        : `Sink bucket '${pipeline.sink}' cannot be reached on this account.`,
      404,
    );
  }
  if (source.kind === sink.kind && source.id === sink.id) {
    return failRun('Source and sink must be two different stores.', 400);
  }

  if (!(await callerMayOperateCloudOwner(supabase, userId, source.ownerId))) {
    return failRun('Operator seat required to read the source store.', 403);
  }
  if (!(await callerMayOperateCloudOwner(supabase, userId, sink.ownerId))) {
    return failRun('Operator seat required to write the sink store.', 403);
  }

  let items: CopyItem[] = [];
  let truncated = false;
  if (source.kind === 'kv') {
    const read = await readKvItems(supabase, source);
    if ('error' in read) return failRun(read.error, read.status);
    items = read.items;
    truncated = read.truncated;
  } else {
    const read = await readStorageItems(supabase, source);
    if ('error' in read) return failRun(read.error, read.status);
    items = read.items;
    truncated = read.truncated;
  }

  let copied = 0;
  let bytes = 0;

  for (const item of items) {
    if (source.kind === 'kv' && sink.kind === 'kv') {
      const wrote = await writeKvItem(supabase, sink, item.key, item.value || '', item.expiresAt);
      if (wrote) return failRun(wrote.error, wrote.status, copied);
      copied += 1;
      bytes += utf8Bytes(item.value || '');
      continue;
    }

    if (source.kind === 'kv' && sink.kind === 'storage') {
      const objectKey = item.key;
      const body = Buffer.from(item.value || '', 'utf8');
      const wrote = await writeStorageItem(supabase, sink, objectKey, body, 'text/plain; charset=utf-8');
      if (wrote) return failRun(wrote.error, wrote.status, copied);
      copied += 1;
      bytes += body.length;
      continue;
    }

    if (source.kind === 'storage' && sink.kind === 'storage') {
      const loaded = await getStoredObject({
        supabase,
        tenantId: source.ownerId,
        bucketName: source.name,
        objectKey: item.objectKey || item.key,
      });
      if (!loaded.ok) return failRun(`Source object '${item.key}' could not be read. ${loaded.message}`, 503, copied);
      const wrote = await writeStorageItem(supabase, sink, item.key, loaded.body, item.contentType || loaded.contentType);
      if (wrote) return failRun(wrote.error, wrote.status, copied);
      copied += 1;
      bytes += loaded.body.length;
      continue;
    }

    const loaded = await getStoredObject({
      supabase,
      tenantId: source.ownerId,
      bucketName: source.name,
      objectKey: item.objectKey || item.key,
    });
    if (!loaded.ok) return failRun(`Source object '${item.key}' could not be read. ${loaded.message}`, 503, copied);
    if (loaded.body.includes(0)) {
      return failRun(`Source object '${item.key}' is not text and cannot be stored as a KV value.`, 400, copied);
    }
    const text = loaded.body.toString('utf8');
    const wrote = await writeKvItem(supabase, sink, item.key, text);
    if (wrote) return failRun(wrote.error, wrote.status, copied);
    copied += 1;
    bytes += loaded.body.length;
  }

  if (sink.kind === 'storage') await refreshBucketTotals(supabase, sink);

  const detail = truncated
    ? `Copied ${copied} item(s). The source list was truncated at the desk copy limit.`
    : `Copied ${copied} item(s) from ${source.kind} '${source.name}' to ${sink.kind} '${sink.name}'.`;
  const resource = await persistRunResult(
    supabase,
    userId,
    current,
    {
      lastRunAt: new Date().toISOString(),
      lastCopied: copied,
      lastBytes: bytes,
      lastError: '',
    },
    'recorded',
    'run',
    'saved',
    detail,
  );
  if (!resource) return { error: 'The run finished, but the pipeline record was not updated.', status: 503, copied, detail };
  return { copied, bytes, detail, resource };
}
