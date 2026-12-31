export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { createHash } from 'crypto';
import { NextRequest } from 'next/server';
import { DatabaseSync } from 'node:sqlite';
import { err, ok } from '@/lib/core/api-response';
import { asRecord, asText, sanitizeCatalogName } from '@/lib/catalog/names';
import { createCatalogResource, listCatalogResources } from '@/lib/catalog/runtime';
import { nextRevision } from '@/lib/sync/crdt';
import { createUserScopedClient } from '@/lib/supabase/server';
import { MAX_OBJECT_BYTES, formatBytes, sanitizeBucketName, sanitizeObjectKey } from '@/lib/storage/objectKeys';
import { putStoredObject } from '@/lib/storage/objectStore';
import { listCloudDeskOwnerIds } from '@/lib/portal/cloudDeskAccess';
import {
  inspectImage,
  parseTransformSpec,
  probeImageRuntime,
  readStoredImage,
  removeStoredImage,
  sanitizeVariantName,
  storeOriginalImage,
  storeVariantImage,
  transformImage,
} from '@/lib/images/runtime';
import { probeHyperdriveOrigin } from '@/lib/hyperdrive/probe';
import {
  MAX_STREAM_BYTES,
  readStreamAsset,
  removeStreamAsset,
  storeStreamAsset,
  streamContentType,
  streamPlaybackPath,
} from '@/lib/stream/runtime';

const PRODUCTS = new Set(['d1', 'vectorize', 'hyperdrive', 'images', 'stream', 'secrets', 'artifacts']);
const RESOURCE_SELECT = 'id, kind, name, status, environment, metadata, revision, created_at, updated_at';
const MAX_SQL = 8000;
const MAX_SELECT_ROWS = 200;
const MAX_D1_TABLES = 40;
const MAX_D1_ROWS = 1000;
const MAX_D1_DUMP = 1_500_000;
const MAX_VECTORS = 400;
const MAX_DIMS = 1536;

type Client = ReturnType<typeof createUserScopedClient>;

type CatalogRow = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision: number;
  created_at: string;
  updated_at: string;
};

type D1Dump = {
  v: 1;
  tables: { name: string; sql: string; rows: Record<string, unknown>[] }[];
};

type StoredVector = {
  id: string;
  values: number[];
  metadata: Record<string, unknown>;
};

async function sessionUser() {
  const supabase = createUserScopedClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

function asCatalog(row: unknown): CatalogRow | null {
  if (!row || typeof row !== 'object') return null;
  const item = row as Record<string, unknown>;
  if (!item.id) return null;
  return {
    id: String(item.id),
    kind: String(item.kind || ''),
    name: String(item.name || ''),
    status: String(item.status || 'recorded'),
    environment: item.environment ? String(item.environment) : null,
    metadata: asRecord(item.metadata),
    revision: Number(item.revision) || 1,
    created_at: String(item.created_at || ''),
    updated_at: String(item.updated_at || ''),
  };
}

async function loadOwned(supabase: Client, userId: string, kind: string, id: string): Promise<CatalogRow | null> {
  const { data } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('id', id)
    .eq('user_id', userId)
    .eq('kind', kind)
    .maybeSingle();
  return asCatalog(data);
}

async function readState(supabase: Client, userId: string, resourceId: string, key: string): Promise<string | null> {
  const { data } = await supabase
    .from('cloud_catalog_state')
    .select('state_value')
    .eq('user_id', userId)
    .eq('resource_id', resourceId)
    .eq('state_key', key)
    .maybeSingle();
  return data?.state_value ? String(data.state_value) : null;
}

async function writeState(
  supabase: Client,
  userId: string,
  resource: CatalogRow,
  key: string,
  value: string,
): Promise<boolean> {
  const { error } = await supabase.from('cloud_catalog_state').upsert(
    {
      user_id: userId,
      resource_id: resource.id,
      state_key: key,
      state_value: value,
      revision: nextRevision(resource.revision),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'resource_id,state_key' },
  );
  return !error;
}

async function patchResource(
  supabase: Client,
  userId: string,
  resource: CatalogRow,
  metadata: Record<string, unknown>,
): Promise<CatalogRow | null> {
  const nextMeta = { ...metadata };
  delete nextMeta.value;
  delete nextMeta.secret;
  delete nextMeta.plaintext;
  const { data, error } = await supabase
    .from('cloud_catalog_resources')
    .update({
      metadata: nextMeta,
      revision: nextRevision(resource.revision),
      actor_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', resource.id)
    .eq('user_id', userId)
    .select(RESOURCE_SELECT)
    .maybeSingle();
  if (error || !data) return null;
  return asCatalog(data);
}

async function writeEvent(supabase: Client, userId: string, resourceId: string, kind: string, action: string, detail: string) {
  await supabase.from('cloud_catalog_events').insert({
    user_id: userId,
    resource_id: resourceId,
    kind,
    action,
    outcome: 'saved',
    detail: detail.slice(0, 300),
  });
}

function jsonSafe(value: unknown): unknown {
  if (typeof value === 'bigint') return Number(value);
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = jsonSafe(item);
    return out;
  }
  return value;
}

function quoteIdent(name: string): string | null {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
  return `"${name.replace(/"/g, '""')}"`;
}

function firstKeyword(sql: string): string {
  const stripped = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ').trim();
  return (stripped.split(/\s+/)[0] || '').toUpperCase();
}

function singleStatement(sql: string): string | null {
  const trimmed = sql.trim().replace(/;+\s*$/, '');
  if (!trimmed || trimmed.length > MAX_SQL) return null;
  if (trimmed.includes(';')) return null;
  if (/\b(ATTACH|DETACH|load_extension)\b/i.test(trimmed)) return null;
  if (/\bVACUUM\b/i.test(trimmed)) return null;
  return trimmed;
}

function emptyDump(): D1Dump {
  return { v: 1, tables: [] };
}

function parseDump(raw: string | null): D1Dump {
  if (!raw) return emptyDump();
  try {
    const parsed = JSON.parse(raw) as D1Dump;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.tables)) return emptyDump();
    return parsed;
  } catch {
    return emptyDump();
  }
}

function restoreDump(db: DatabaseSync, dump: D1Dump) {
  for (const table of dump.tables.slice(0, MAX_D1_TABLES)) {
    const ident = quoteIdent(table.name);
    if (!ident || !table.sql || /\b(ATTACH|DETACH)\b/i.test(table.sql)) continue;
    db.exec(table.sql);
    for (const row of table.rows.slice(0, MAX_D1_ROWS)) {
      const cols = Object.keys(row).map(quoteIdent).filter((item): item is string => Boolean(item));
      if (!cols.length) continue;
      const placeholders = cols.map(() => '?').join(', ');
      const values = Object.keys(row)
        .filter((key) => quoteIdent(key))
        .map((key) => {
          const value = row[key];
          if (value == null) return null;
          if (typeof value === 'number' || typeof value === 'string') return value;
          if (typeof value === 'bigint') return Number(value);
          return JSON.stringify(value);
        });
      db.prepare(`INSERT INTO ${ident} (${cols.join(', ')}) VALUES (${placeholders})`).run(...values);
    }
  }
}

function dumpDatabase(db: DatabaseSync): D1Dump {
  const master = db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as { name: string; sql: string }[];
  const tables: D1Dump['tables'] = [];
  for (const table of master.slice(0, MAX_D1_TABLES)) {
    const ident = quoteIdent(String(table.name || ''));
    if (!ident || !table.sql) continue;
    const rows = (db.prepare(`SELECT * FROM ${ident} LIMIT ${MAX_D1_ROWS}`).all() as Record<string, unknown>[]).map(
      (row) => jsonSafe(row) as Record<string, unknown>,
    );
    tables.push({ name: String(table.name), sql: String(table.sql), rows });
  }
  return { v: 1, tables };
}

function openD1(dump: D1Dump): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  try {
    db.enableLoadExtension(false);
  } catch {
    /* extension loading stays off by default */
  }
  try {
    const defensive = (db as DatabaseSync & { enableDefensive?: (on: boolean) => void }).enableDefensive;
    if (typeof defensive === 'function') defensive.call(db, true);
  } catch {
    /* older sqlite builds omit defensive mode */
  }
  restoreDump(db, dump);
  return db;
}

function runD1Sql(dump: D1Dump, sqlRaw: string): { dump: D1Dump; columns: string[]; rows: Record<string, unknown>[]; mutated: boolean; changes: number } | { error: string } {
  const sql = singleStatement(sqlRaw);
  if (!sql) return { error: 'Enter one SQL statement without ATTACH, VACUUM, or extra semicolons.' };
  const keyword = firstKeyword(sql);
  const readOnly = keyword === 'SELECT' || keyword === 'WITH' || keyword === 'EXPLAIN';
  const pragmaOk = keyword === 'PRAGMA' && /^PRAGMA\s+(table_list|table_info|table_xinfo)\b/i.test(sql);
  const writeOk = ['INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'REPLACE'].includes(keyword);
  if (!readOnly && !pragmaOk && !writeOk) {
    return { error: 'This desk runs SELECT, WITH, EXPLAIN, table PRAGMA, and CREATE/INSERT/UPDATE/DELETE on this account’s in-process database.' };
  }
  let db: DatabaseSync | null = null;
  try {
    db = openD1(dump);
    if (readOnly || pragmaOk) {
      const stmt = db.prepare(sql);
      const rows = (stmt.all() as Record<string, unknown>[]).slice(0, MAX_SELECT_ROWS).map((row) => jsonSafe(row) as Record<string, unknown>);
      const columns = rows[0] ? Object.keys(rows[0]) : [];
      return { dump, columns, rows, mutated: false, changes: 0 };
    }
    db.exec(sql);
    const next = dumpDatabase(db);
    const encoded = JSON.stringify(next);
    if (encoded.length > MAX_D1_DUMP) return { error: 'This database dump is too large to store on this deployment.' };
    return { dump: next, columns: [], rows: [], mutated: true, changes: 1 };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'SQL did not run.';
    return { error: message.slice(0, 200) };
  } finally {
    db?.close();
  }
}

function parseVectors(raw: unknown, dimensions: number): StoredVector[] | { error: string } {
  const list = Array.isArray(raw) ? raw : [];
  if (!list.length) return { error: 'Provide at least one vector as JSON.' };
  if (list.length > MAX_VECTORS) return { error: `This index stores at most ${MAX_VECTORS} vectors.` };
  const out: StoredVector[] = [];
  for (const item of list) {
    const row = asRecord(item);
    const id = asText(row.id, 80);
    const values = Array.isArray(row.values) ? row.values.map((n) => Number(n)) : [];
    if (!id || values.length !== dimensions || values.some((n) => !Number.isFinite(n))) {
      return { error: `Each vector needs an id and ${dimensions} finite numbers.` };
    }
    out.push({ id, values, metadata: asRecord(row.metadata) });
  }
  return out;
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}

function euclidean(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

function parseQueryVector(raw: unknown, dimensions: number): number[] | null {
  let values: unknown = raw;
  if (typeof raw === 'string') {
    try {
      values = JSON.parse(raw);
    } catch {
      values = raw.split(/[\s,]+/).filter(Boolean);
    }
  }
  if (!Array.isArray(values)) return null;
  const nums = values.map((n) => Number(n));
  if (nums.length !== dimensions || nums.some((n) => !Number.isFinite(n))) return null;
  return nums;
}

function publicSecret(resource: CatalogRow) {
  const metadata = { ...resource.metadata };
  delete metadata.value;
  delete metadata.secret;
  delete metadata.plaintext;
  const versions = Array.isArray(metadata.versions) ? metadata.versions : [];
  return {
    ...resource,
    metadata: {
      ...metadata,
      versions: versions.map((item) => {
        const row = asRecord(item);
        const hash = asText(row.hash, 80);
        return {
          version: asText(row.version, 20) || '1',
          hashPrefix: hash ? `${hash.slice(0, 12)}…` : '',
          createdAt: asText(row.createdAt, 40),
        };
      }),
    },
  };
}

async function storageCapability(supabase: Client, user: { id: string }) {
  try {
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'storage')) {
      return { available: false, buckets: [] as { id: string; name: string }[], detail: 'Object storage license is not active for this account. Artifacts stay catalog-only.' };
    }
  } catch {
    /* missing license table keeps older deploys open */
  }
  const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
  const { data, error } = await supabase
    .from('cloud_storage_buckets')
    .select('id, name, tenant_id, status')
    .in('tenant_id', ownerIds.length ? ownerIds : [user.id])
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    return { available: false, buckets: [] as { id: string; name: string }[], detail: 'Object storage is not readable for this account. Artifacts stay catalog-only.' };
  }
  const buckets = (data || [])
    .filter((row) => String(row.status || 'active') !== 'suspended')
    .map((row) => ({ id: String(row.id), name: String(row.name) }));
  return {
    available: true,
    buckets,
    detail: buckets.length
      ? 'Artifact bytes upload into this account’s object store.'
      : 'Object storage answered. Create or reuse a bucket named artifacts to store blobs.',
  };
}

async function ensureArtifactsBucket(supabase: Client, userId: string): Promise<{ id: string; name: string; tenantId: string } | { error: string }> {
  const cap = await storageCapability(supabase, { id: userId });
  if (!cap.available) return { error: cap.detail };
  const existing = cap.buckets.find((row) => row.name === 'artifacts') || cap.buckets[0];
  if (existing) {
    const { data } = await supabase.from('cloud_storage_buckets').select('id, name, tenant_id').eq('id', existing.id).maybeSingle();
    if (!data) return { error: 'The storage bucket could not be opened.' };
    return { id: String(data.id), name: String(data.name), tenantId: String(data.tenant_id || userId) };
  }
  const name = sanitizeBucketName('artifacts');
  if (!name) return { error: 'The artifacts bucket name is invalid.' };
  const id = crypto.randomUUID();
  const { error } = await supabase.from('cloud_storage_buckets').insert({
    id,
    tenant_id: userId,
    name,
    region: 'ap_south_mumbai',
    public_access: false,
    cors_enabled: false,
    object_count: 0,
    size_bytes: 0,
    status: 'active',
    created_at: new Date().toISOString(),
  });
  if (error) return { error: 'A storage bucket could not be created for this account. Artifacts stay catalog-only.' };
  return { id, name, tenantId: userId };
}

async function capabilities(supabase: Client, user: { id: string }) {
  const storage = await storageCapability(supabase, user);
  const images = await probeImageRuntime();
  return {
    d1: { engine: 'sqlite-memory', isolated: true },
    vectorize: { search: 'brute-force' },
    hyperdrive: { originStored: true, poolLatency: null, poolConnected: false, probe: 'tcp-origin' },
    images: {
      transform: images.ok,
      engine: images.engine,
      version: images.version,
      reason: images.reason,
    },
    stream: { playback: true, reason: 'Uploaded MP4, WebM, or audio files play from this account store. This is not a global Stream CDN.' },
    secrets: { writeOnly: true, hash: 'sha256' },
    artifacts: { storage: storage.available, buckets: storage.buckets, detail: storage.detail },
  };
}

type StoredVariant = {
  name: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  quality: number;
  fit: string;
  latencyMs: number;
};

function storedVariants(metadata: Record<string, unknown>): StoredVariant[] {
  const raw = metadata.variants;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        name: String(row.name || ''),
        format: String(row.format || ''),
        width: Number(row.width) || 0,
        height: Number(row.height) || 0,
        bytes: Number(row.bytes) || 0,
        quality: Number(row.quality) || 0,
        fit: String(row.fit || ''),
        latencyMs: Number(row.latencyMs) || 0,
      };
    })
    .filter((row) => row.name);
}

function imagePreviewPath(id: string, preview: string): string {
  return `/api/portal/ai-storage-runtime?product=images&id=${encodeURIComponent(id)}&preview=${encodeURIComponent(preview)}`;
}

export async function GET(req: NextRequest) {
  const { supabase, user } = await sessionUser();
  if (!user) return err('UNAUTHORIZED', 'Sign in to use this runtime.', { status: 401 });
  const url = new URL(req.url);
  const product = String(url.searchParams.get('product') || '');
  const id = String(url.searchParams.get('id') || '');
  const caps = await capabilities(supabase, user);
  if (!product) return ok({ capabilities: caps });
  if (!PRODUCTS.has(product)) return err('BAD_REQUEST', 'Unknown runtime product.', { status: 400 });

  if (product === 'images') {
    const preview = String(url.searchParams.get('preview') || '');
    if (preview) {
      if (!id) return err('BAD_REQUEST', 'Image id is required.', { status: 400 });
      const row = await loadOwned(supabase, user.id, 'images', id);
      if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
      const variantName = preview === 'original' ? null : sanitizeVariantName(preview);
      if (preview !== 'original' && !variantName) return err('BAD_REQUEST', 'Variant name is invalid.', { status: 400 });
      const format = preview === 'original'
        ? String(row.metadata.originalFormat || 'png')
        : storedVariants(row.metadata).find((item) => item.name === variantName)?.format || '';
      if (!format) return err('NOT_FOUND', 'That variant is not stored on this image.', { status: 404 });
      const stored = await readStoredImage({
        userId: user.id,
        resourceId: row.id,
        variant: variantName,
        format,
      });
      if (!stored.ok) return err('NOT_FOUND', stored.error, { status: 404 });
      return new Response(new Uint8Array(stored.body), {
        status: 200,
        headers: {
          'Content-Type': stored.contentType,
          'Cache-Control': 'private, no-store',
        },
      });
    }
    if (!id) return ok({ capabilities: caps.images, transform: caps.images.transform });
    const row = await loadOwned(supabase, user.id, 'images', id);
    if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
    const variants = storedVariants(row.metadata);
    return ok({
      resource: row,
      capabilities: caps.images,
      stored: Boolean(row.metadata.stored),
      original: row.metadata.stored
        ? {
            width: Number(row.metadata.originalWidth) || 0,
            height: Number(row.metadata.originalHeight) || 0,
            format: String(row.metadata.originalFormat || ''),
            bytes: Number(row.metadata.originalBytes) || 0,
            preview: imagePreviewPath(row.id, 'original'),
          }
        : null,
      variants: variants.map((item) => ({ ...item, preview: imagePreviewPath(row.id, item.name) })),
      lastTransformMs: typeof row.metadata.lastTransformMs === 'number' ? row.metadata.lastTransformMs : null,
    });
  }
  if (product === 'stream') {
    const playback = String(url.searchParams.get('playback') || '');
    if (playback) {
      if (!id) return err('BAD_REQUEST', 'Stream id is required.', { status: 400 });
      const row = await loadOwned(supabase, user.id, 'stream', id);
      if (!row) return err('NOT_FOUND', 'That video asset is not on this desk.', { status: 404 });
      const stored = await readStreamAsset(user.id, row.id);
      if (!stored) return err('NOT_FOUND', 'No uploaded media is stored for this asset.', { status: 404 });
      return new Response(new Uint8Array(stored), {
        status: 200,
        headers: {
          'Content-Type': String(row.metadata.contentType || 'video/mp4'),
          'Cache-Control': 'private, no-store',
        },
      });
    }
    if (!id) return ok({ capabilities: caps.stream, playback: caps.stream.playback });
    const row = await loadOwned(supabase, user.id, 'stream', id);
    if (!row) return err('NOT_FOUND', 'That video asset is not on this desk.', { status: 404 });
    return ok({
      resource: row,
      stored: Boolean(row.metadata.stored),
      playback: Boolean(row.metadata.stored),
      playbackUrl: row.metadata.stored ? streamPlaybackPath(row.id) : null,
      capabilities: caps.stream,
    });
  }
  if (product === 'hyperdrive') {
    if (!id) return ok({ capabilities: caps.hyperdrive });
    const row = await loadOwned(supabase, user.id, 'hyperdrive', id);
    if (!row) return err('NOT_FOUND', 'That accelerator is not on this desk.', { status: 404 });
    const originHost = asText(row.metadata.originHost, 200);
    const originPort = asText(row.metadata.originPort, 8) || '5432';
    const probe = originHost ? await probeHyperdriveOrigin(originHost, originPort) : { poolConnected: false, poolLatency: null, reason: 'Store an origin host before probing.' };
    return ok({
      resource: row,
      originHost,
      originPort,
      database: asText(row.metadata.database, 80),
      poolLatency: probe.poolLatency,
      poolConnected: probe.poolConnected,
      probeReason: probe.reason,
    });
  }
  if (product === 'secrets') {
    if (!id) {
      const listed = await listCatalogResources(supabase, user.id, 'secrets');
      const rows = ((listed.data || []) as unknown[]).map(asCatalog).filter((row): row is CatalogRow => Boolean(row)).map(publicSecret);
      return ok({ resources: rows, capabilities: caps.secrets });
    }
    const row = await loadOwned(supabase, user.id, 'secrets', id);
    if (!row) return err('NOT_FOUND', 'That secret is not on this desk.', { status: 404 });
    return ok({ resource: publicSecret(row) });
  }
  if (product === 'd1') {
    if (!id) return ok({ capabilities: caps.d1 });
    const row = await loadOwned(supabase, user.id, 'd1', id);
    if (!row) return err('NOT_FOUND', 'That database is not on this desk.', { status: 404 });
    const dump = parseDump(await readState(supabase, user.id, row.id, 'sqlite'));
    return ok({
      resource: row,
      tables: dump.tables.map((table) => ({ name: table.name, rows: table.rows.length })),
    });
  }
  if (product === 'vectorize') {
    if (!id) return ok({ capabilities: caps.vectorize });
    const row = await loadOwned(supabase, user.id, 'vectorize', id);
    if (!row) return err('NOT_FOUND', 'That index is not on this desk.', { status: 404 });
    let vectors: StoredVector[] = [];
    try {
      vectors = JSON.parse((await readState(supabase, user.id, row.id, 'vectors')) || '[]') as StoredVector[];
    } catch {
      vectors = [];
    }
    return ok({ resource: row, vectorCount: Array.isArray(vectors) ? vectors.length : 0, dimensions: Number(row.metadata.dimensions) || 0 });
  }
  if (product === 'artifacts') {
    return ok({ capabilities: caps.artifacts });
  }
  return ok({ capabilities: caps });
}

async function handleJson(supabase: Client, userId: string, body: Record<string, unknown>) {
  const product = asText(body.product, 40);
  const action = asText(body.action, 40).toLowerCase();
  const id = asText(body.id, 80);
  if (!PRODUCTS.has(product)) return err('BAD_REQUEST', 'Unknown runtime product.', { status: 400 });

  if (product === 'd1' && action === 'init') {
    const row = await loadOwned(supabase, userId, 'd1', id);
    if (!row) return err('NOT_FOUND', 'That database is not on this desk.', { status: 404 });
    const existing = await readState(supabase, userId, row.id, 'sqlite');
    if (!existing) await writeState(supabase, userId, row, 'sqlite', JSON.stringify(emptyDump()));
    return ok({ ready: true, tables: parseDump(existing).tables.map((table) => table.name) });
  }

  if (product === 'd1' && action === 'query') {
    const row = await loadOwned(supabase, userId, 'd1', id);
    if (!row) return err('NOT_FOUND', 'That database is not on this desk.', { status: 404 });
    const sql = asText(body.sql || body.query, MAX_SQL);
    const dump = parseDump(await readState(supabase, userId, row.id, 'sqlite'));
    const ran = runD1Sql(dump, sql);
    if ('error' in ran) return err('BAD_REQUEST', ran.error, { status: 400 });
    if (ran.mutated) {
      const saved = await writeState(supabase, userId, row, 'sqlite', JSON.stringify(ran.dump));
      if (!saved) return err('UNAVAILABLE', 'The database change was not stored.', { status: 503 });
    }
    const metadata = { ...row.metadata, lastQuery: sql.slice(0, 500), lastQueryAt: new Date().toISOString(), tableCount: ran.dump.tables.length };
    await patchResource(supabase, userId, row, metadata);
    await writeEvent(supabase, userId, row.id, 'd1', 'query', ran.mutated ? 'sqlite write' : `sqlite select ${ran.rows.length} rows`);
    return ok({
      columns: ran.columns,
      rows: ran.rows,
      mutated: ran.mutated,
      tables: ran.dump.tables.map((table) => ({ name: table.name, rows: table.rows.length })),
    });
  }

  if (product === 'vectorize' && action === 'upsert') {
    const row = await loadOwned(supabase, userId, 'vectorize', id);
    if (!row) return err('NOT_FOUND', 'That index is not on this desk.', { status: 404 });
    const dimensions = Number(row.metadata.dimensions) || Number(body.dimensions) || 0;
    if (!Number.isInteger(dimensions) || dimensions < 1 || dimensions > MAX_DIMS) {
      return err('BAD_REQUEST', `Dimensions must be an integer from 1 to ${MAX_DIMS}.`, { status: 400 });
    }
    let incomingRaw: unknown = body.vectors;
    if (typeof body.vectorsJson === 'string') {
      try {
        incomingRaw = JSON.parse(String(body.vectorsJson));
      } catch {
        return err('BAD_REQUEST', 'Vectors must be a JSON array of { id, values }.', { status: 400 });
      }
    }
    const incoming = parseVectors(incomingRaw, dimensions);
    if ('error' in incoming) return err('BAD_REQUEST', incoming.error, { status: 400 });
    let current: StoredVector[] = [];
    try {
      current = JSON.parse((await readState(supabase, userId, row.id, 'vectors')) || '[]') as StoredVector[];
    } catch {
      current = [];
    }
    const byId = new Map(current.filter((item) => item && item.id).map((item) => [item.id, item]));
    for (const item of incoming) byId.set(item.id, item);
    const next = Array.from(byId.values());
    if (next.length > MAX_VECTORS) return err('BAD_REQUEST', `This index stores at most ${MAX_VECTORS} vectors.`, { status: 400 });
    const saved = await writeState(supabase, userId, row, 'vectors', JSON.stringify(next));
    if (!saved) return err('UNAVAILABLE', 'Vectors were not stored.', { status: 503 });
    await patchResource(supabase, userId, row, { ...row.metadata, dimensions: String(dimensions), vectorCount: next.length });
    await writeEvent(supabase, userId, row.id, 'vectorize', 'upsert', `${incoming.length} vectors`);
    return ok({ vectorCount: next.length, dimensions });
  }

  if (product === 'vectorize' && action === 'query') {
    const row = await loadOwned(supabase, userId, 'vectorize', id);
    if (!row) return err('NOT_FOUND', 'That index is not on this desk.', { status: 404 });
    const dimensions = Number(row.metadata.dimensions) || 0;
    let stored: StoredVector[] = [];
    try {
      stored = JSON.parse((await readState(supabase, userId, row.id, 'vectors')) || '[]') as StoredVector[];
    } catch {
      stored = [];
    }
    if (!Array.isArray(stored) || stored.length === 0) {
      return err('BAD_REQUEST', 'No embeddings are stored on this index. Neighbor search stays closed until vectors are saved.', { status: 400 });
    }
    const query = parseQueryVector(body.vector || body.query, dimensions);
    if (!query) return err('BAD_REQUEST', `Query vector must contain ${dimensions} finite numbers.`, { status: 400 });
    const metric = asText(row.metadata.metric, 20) || 'cosine';
    const topK = Math.min(20, Math.max(1, Number(body.topK) || 5));
    const scored = stored
      .filter((item) => Array.isArray(item.values) && item.values.length === dimensions)
      .map((item) => {
        const score =
          metric === 'euclidean' ? -euclidean(query, item.values) : metric === 'dot' ? dot(query, item.values) : cosine(query, item.values);
        return { id: item.id, score, metadata: item.metadata || {} };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
    await patchResource(supabase, userId, row, {
      ...row.metadata,
      lastQueryAt: new Date().toISOString(),
      lastMatchCount: scored.length,
    });
    await writeEvent(supabase, userId, row.id, 'vectorize', 'query', `${scored.length} neighbors`);
    return ok({ matches: scored, metric, searched: stored.length });
  }

  if (product === 'secrets' && action === 'store') {
    const name = sanitizeCatalogName(body.name);
    const value = typeof body.value === 'string' ? body.value : '';
    if (!name) return err('BAD_REQUEST', 'Name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
    if (!value) return err('BAD_REQUEST', 'A secret value is required.', { status: 400 });
    const created = await createCatalogResource(supabase, userId, {
      kind: 'secrets',
      name,
      environment: asText(body.environment, 40) || null,
      metadata: { environment: asText(body.environment, 40), version: asText(body.version, 20) || '1', value },
    });
    if ('error' in created && created.error) {
      return err(created.status === 409 ? 'CONFLICT' : 'BAD_REQUEST', created.error, { status: created.status || 400 });
    }
    const resource = asCatalog(created.resource);
    if (!resource) return err('UNAVAILABLE', 'The secret was not stored.', { status: 503 });
    const hash = asText(resource.metadata.hash, 80) || createHash('sha256').update(value).digest('hex');
    const version = asText(body.version, 20) || '1';
    const patched = await patchResource(supabase, userId, resource, {
      ...resource.metadata,
      hash,
      version,
      versions: [{ version, hash, createdAt: new Date().toISOString() }],
    });
    return ok({ resource: publicSecret(patched || resource) });
  }

  if (product === 'secrets' && action === 'rotate') {
    const row = await loadOwned(supabase, userId, 'secrets', id);
    if (!row) return err('NOT_FOUND', 'That secret is not on this desk.', { status: 404 });
    const value = typeof body.value === 'string' ? body.value : '';
    if (!value) return err('BAD_REQUEST', 'A replacement value is required.', { status: 400 });
    const hash = createHash('sha256').update(value).digest('hex');
    const prior = Array.isArray(row.metadata.versions) ? row.metadata.versions.map(asRecord) : [];
    const currentVersion = Number(asText(row.metadata.version, 20) || String(prior.length || 1)) || prior.length || 1;
    const version = String(currentVersion + 1);
    const versions = [
      ...prior.map((item) => ({
        version: asText(item.version, 20) || '1',
        hash: asText(item.hash, 80),
        createdAt: asText(item.createdAt, 40),
      })),
      { version, hash, createdAt: new Date().toISOString() },
    ].filter((item) => item.hash);
    if (!prior.length && asText(row.metadata.hash, 80)) {
      versions.unshift({
        version: asText(row.metadata.version, 20) || '1',
        hash: asText(row.metadata.hash, 80),
        createdAt: row.created_at,
      });
    }
    const patched = await patchResource(supabase, userId, row, { ...row.metadata, hash, version, versions });
    if (!patched) return err('UNAVAILABLE', 'The secret was not rotated.', { status: 503 });
    await writeEvent(supabase, userId, row.id, 'secrets', 'rotate', `version ${version}`);
    return ok({ resource: publicSecret(patched) });
  }

  if (product === 'images' && action === 'transform') {
    const probe = await probeImageRuntime();
    if (!probe.ok) return err('UNAVAILABLE', probe.reason, { status: 503 });
    const row = await loadOwned(supabase, userId, 'images', id);
    if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
    if (!row.metadata.stored) return err('BAD_REQUEST', 'Upload an image before transforming.', { status: 400 });
    const variantName = sanitizeVariantName(body.variant || body.name);
    if (!variantName) return err('BAD_REQUEST', 'Variant name must be 1–40 letters, numbers, underscores, or hyphens.', { status: 400 });
    const parsed = parseTransformSpec(body);
    if (!parsed.ok) return err('BAD_REQUEST', parsed.error, { status: 400 });
    const original = await readStoredImage({
      userId,
      resourceId: row.id,
      format: String(row.metadata.originalFormat || 'png'),
    });
    if (!original.ok) return err('NOT_FOUND', original.error, { status: 404 });
    const transformed = await transformImage(original.body, parsed.spec);
    if ('error' in transformed) return err('BAD_REQUEST', transformed.error, { status: 400 });
    const previous = storedVariants(row.metadata).find((item) => item.name === variantName);
    if (previous && previous.format !== transformed.meta.format) {
      await removeStoredImage({ userId, resourceId: row.id, variant: variantName, format: previous.format });
    }
    const saved = await storeVariantImage({
      userId,
      resourceId: row.id,
      name: variantName,
      body: transformed.body,
      format: transformed.meta.format,
    });
    if (!saved.ok) return err('STORE_FAILED', saved.error, { status: 503 });
    const nextVariant: StoredVariant = {
      name: variantName,
      format: transformed.meta.format,
      width: transformed.meta.width,
      height: transformed.meta.height,
      bytes: transformed.meta.bytes,
      quality: parsed.spec.quality,
      fit: parsed.spec.fit,
      latencyMs: transformed.latencyMs,
    };
    const variants = [...storedVariants(row.metadata).filter((item) => item.name !== variantName), nextVariant];
    const patched = await patchResource(supabase, userId, row, {
      ...row.metadata,
      variants,
      lastTransformMs: transformed.latencyMs,
      lastTransformAt: new Date().toISOString(),
      lastVariant: variantName,
    });
    await writeEvent(supabase, userId, row.id, 'images', 'transform', `${variantName} ${transformed.meta.width}x${transformed.meta.height} ${transformed.latencyMs}ms`);
    return ok({
      resource: patched,
      variant: { ...nextVariant, preview: imagePreviewPath(row.id, variantName) },
      latencyMs: transformed.latencyMs,
      originalPreview: imagePreviewPath(row.id, 'original'),
    });
  }

  if (product === 'images' && action === 'delete-variant') {
    const row = await loadOwned(supabase, userId, 'images', id);
    if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
    const variantName = sanitizeVariantName(body.variant || body.name);
    if (!variantName) return err('BAD_REQUEST', 'Variant name is required.', { status: 400 });
    const current = storedVariants(row.metadata).find((item) => item.name === variantName);
    if (!current) return err('NOT_FOUND', 'That variant is not stored on this image.', { status: 404 });
    await removeStoredImage({ userId, resourceId: row.id, variant: variantName, format: current.format });
    const variants = storedVariants(row.metadata).filter((item) => item.name !== variantName);
    const patched = await patchResource(supabase, userId, row, { ...row.metadata, variants });
    await writeEvent(supabase, userId, row.id, 'images', 'delete-variant', variantName);
    return ok({ resource: patched, variants });
  }

  if (product === 'images' && action === 'delete-bytes') {
    const row = await loadOwned(supabase, userId, 'images', id);
    if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
    await removeStoredImage({ userId, resourceId: row.id });
    await writeEvent(supabase, userId, row.id, 'images', 'delete-bytes', row.name);
    return ok({ deleted: true });
  }

  if (product === 'hyperdrive' && action === 'save-origin') {
    const row = await loadOwned(supabase, userId, 'hyperdrive', id);
    if (!row) return err('NOT_FOUND', 'That accelerator is not on this desk.', { status: 404 });
    const originHost = asText(body.originHost, 200);
    const originPort = asText(body.originPort, 8) || '5432';
    const database = asText(body.database, 80);
    if (!originHost) return err('BAD_REQUEST', 'Origin host is required.', { status: 400 });
    const patched = await patchResource(supabase, userId, row, { ...row.metadata, originHost, originPort, database });
    if (!patched) return err('UNAVAILABLE', 'Origin settings were not saved.', { status: 503 });
    await writeEvent(supabase, userId, row.id, 'hyperdrive', 'save-origin', `${originHost}:${originPort}`);
    const probe = await probeHyperdriveOrigin(originHost, originPort);
    return ok({ resource: patched, poolLatency: probe.poolLatency, poolConnected: probe.poolConnected, probeReason: probe.reason });
  }

  return err('BAD_REQUEST', 'Unknown runtime action.', { status: 400 });
}

async function handleStreamUpload(supabase: Client, user: { id: string }, form: FormData) {
  const id = asText(form.get('id'), 80);
  const file = form.get('file');
  const row = await loadOwned(supabase, user.id, 'stream', id);
  if (!row) return err('NOT_FOUND', 'That video asset is not on this desk.', { status: 404 });
  if (!(file instanceof File)) return err('BAD_REQUEST', 'Attach a media file to upload.', { status: 400 });
  if (file.size <= 0) return err('BAD_REQUEST', 'The selected file is empty.', { status: 400 });
  if (file.size > MAX_STREAM_BYTES) {
    return err('BAD_REQUEST', `Stream uploads are limited to ${Math.round(MAX_STREAM_BYTES / (1024 * 1024))} MB.`, { status: 400 });
  }
  const contentType = streamContentType(file.type, file.name || '');
  if (!contentType) return err('BAD_REQUEST', 'Upload an MP4, WebM, OGG, MP3, M4A, or WAV file.', { status: 400 });
  const body = Buffer.from(await file.arrayBuffer());
  await storeStreamAsset({ userId: user.id, resourceId: row.id, body });
  const patched = await patchResource(supabase, user.id, row, {
    ...row.metadata,
    stored: true,
    contentType,
    sizeBytes: body.length,
    originalName: asText(file.name, 120) || 'media',
  });
  await writeEvent(supabase, user.id, row.id, 'stream', 'upload', `${contentType} ${body.length} bytes`);
  return ok({
    resource: patched,
    stored: true,
    playback: true,
    playbackUrl: streamPlaybackPath(row.id),
  });
}

async function handleImageUpload(supabase: Client, user: { id: string }, form: FormData) {
  const probe = await probeImageRuntime();
  if (!probe.ok) return err('UNAVAILABLE', probe.reason, { status: 503 });
  const id = asText(form.get('id'), 80);
  const file = form.get('file');
  const row = await loadOwned(supabase, user.id, 'images', id);
  if (!row) return err('NOT_FOUND', 'That image is not on this desk.', { status: 404 });
  if (!(file instanceof File)) return err('BAD_REQUEST', 'Attach an image file to upload.', { status: 400 });
  if (file.size <= 0) return err('BAD_REQUEST', 'The selected file is empty.', { status: 400 });
  const body = Buffer.from(await file.arrayBuffer());
  const inspected = await inspectImage(body);
  if ('error' in inspected) return err('BAD_REQUEST', inspected.error, { status: 400 });
  if (row.metadata.stored && row.metadata.originalFormat) {
    await removeStoredImage({ userId: user.id, resourceId: row.id });
  }
  const saved = await storeOriginalImage({
    userId: user.id,
    resourceId: row.id,
    body,
    format: inspected.format,
  });
  if (!saved.ok) return err('STORE_FAILED', saved.error, { status: 503 });
  const patched = await patchResource(supabase, user.id, row, {
    ...row.metadata,
    stored: true,
    originalFormat: inspected.format,
    originalWidth: inspected.width,
    originalHeight: inspected.height,
    originalBytes: inspected.bytes,
    originalName: asText(file.name, 120) || 'image',
    variants: [],
    lastTransformMs: null,
  });
  await writeEvent(supabase, user.id, row.id, 'images', 'upload', `${inspected.width}x${inspected.height} ${inspected.format}`);
  return ok({
    resource: patched,
    original: {
      ...inspected,
      preview: imagePreviewPath(row.id, 'original'),
    },
  });
}

async function handleArtifactUpload(supabase: Client, user: { id: string }, form: FormData) {
  const id = asText(form.get('id'), 80);
  const file = form.get('file');
  const row = await loadOwned(supabase, user.id, 'artifacts', id);
  if (!row) return err('NOT_FOUND', 'That artifact is not on this desk.', { status: 404 });
  if (!(file instanceof File)) return err('BAD_REQUEST', 'Attach a file to upload.', { status: 400 });
  if (file.size <= 0) return err('BAD_REQUEST', 'The selected file is empty.', { status: 400 });
  if (file.size > MAX_OBJECT_BYTES) {
    return err('BAD_REQUEST', `Artifact uploads are limited to ${formatBytes(MAX_OBJECT_BYTES)}.`, { status: 400 });
  }
  const bucket = await ensureArtifactsBucket(supabase, user.id);
  if ('error' in bucket) return err('UNAVAILABLE', bucket.error, { status: 503 });
  const revision = asText(form.get('revisionLabel') || row.metadata.revisionLabel, 40) || '1';
  const objectKey = sanitizeObjectKey(`artifacts/${row.id}/${revision}/${file.name || 'blob'}`);
  if (!objectKey) return err('BAD_REQUEST', 'Object key may use letters, numbers, and . _ - / only.', { status: 400 });
  const body = Buffer.from(await file.arrayBuffer());
  const contentType = file.type || asText(row.metadata.contentType, 80) || 'application/octet-stream';
  const stored = await putStoredObject({
    supabase,
    tenantId: bucket.tenantId,
    bucketName: bucket.name,
    objectKey,
    body,
    contentType,
  });
  if (!stored.ok) return err('STORE_FAILED', 'The object store could not save this artifact.', { status: 503 });
  const etag = createHash('md5').update(body).digest('hex');
  const { error: upsertError } = await supabase.from('cloud_storage_objects').upsert(
    {
      bucket_id: bucket.id,
      tenant_id: bucket.tenantId,
      object_key: objectKey,
      size_bytes: body.length,
      content_type: contentType,
      etag,
      storage_class: 'standard',
      uploaded_at: new Date().toISOString(),
    },
    { onConflict: 'bucket_id,object_key' },
  );
  if (upsertError) return err('PERSIST_FAILED', 'The object metadata was not saved.', { status: 503 });
  const patched = await patchResource(supabase, user.id, row, {
    ...row.metadata,
    revisionLabel: revision,
    contentType,
    sizeBytes: body.length,
    sizeNote: formatBytes(body.length),
    storageBucketId: bucket.id,
    storageBucket: bucket.name,
    objectKey,
    stored: true,
  });
  await writeEvent(supabase, user.id, row.id, 'artifacts', 'upload', objectKey);
  return ok({
    resource: patched,
    bucketId: bucket.id,
    objectKey,
    sizeBytes: body.length,
    download: `/api/cloud/storage?bucket=${encodeURIComponent(bucket.id)}&download=${encodeURIComponent(objectKey)}`,
  });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await sessionUser();
  if (!user) return err('UNAUTHORIZED', 'Sign in to use this runtime.', { status: 401 });
  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    if (asText(form.get('product'), 40) === 'images') return handleImageUpload(supabase, user, form);
    if (asText(form.get('product'), 40) === 'stream') return handleStreamUpload(supabase, user, form);
    return handleArtifactUpload(supabase, user, form);
  }
  const body = asRecord(await req.json().catch(() => null));
  if (!Object.keys(body).length) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  return handleJson(supabase, user.id, body);
}
