/**
 * Staff storage operator helpers — inventory mapping only.
 * Never forwards S3 credentials, object bytes, or customer secrets.
 */

import { formatBytes, normalizeStorageRegion, regionLabel } from '@/lib/storage/objectKeys';

export type StorageCountSource = 'live' | 'catalog';

export type AdminStorageBucket = {
  id: string;
  name: string;
  region: string;
  regionLabel: string;
  status: string;
  publicAccess: boolean;
  createdAt: string;
  tenantId: string;
  ownerEmail: string;
  objects: number;
  sizeBytes: number;
  sizeLabel: string;
  countsSource: StorageCountSource;
};

export type AdminStorageObject = {
  id: string;
  key: string;
  sizeBytes: number;
  sizeLabel: string;
  contentType: string;
  uploadedAt: string;
};

type BucketRow = {
  id?: unknown;
  name?: unknown;
  region?: unknown;
  status?: unknown;
  public_access?: unknown;
  created_at?: unknown;
  tenant_id?: unknown;
  object_count?: unknown;
  size_bytes?: unknown;
};

type ObjectRow = {
  id?: unknown;
  bucket_id?: unknown;
  object_key?: unknown;
  size_bytes?: unknown;
  content_type?: unknown;
  uploaded_at?: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key/i;

export function stripStorageSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function aggregateLiveCounts(
  rows: Array<{ bucket_id?: unknown; size_bytes?: unknown }>
): Map<string, { objects: number; sizeBytes: number }> {
  const map = new Map<string, { objects: number; sizeBytes: number }>();
  for (const row of rows) {
    const id = String(row.bucket_id || '');
    if (!id) continue;
    const cur = map.get(id) || { objects: 0, sizeBytes: 0 };
    cur.objects += 1;
    cur.sizeBytes += Number(row.size_bytes || 0);
    map.set(id, cur);
  }
  return map;
}

export function mapAdminBucket(
  row: BucketRow,
  live: { objects: number; sizeBytes: number } | undefined,
  ownerEmail: string,
  countsSource: StorageCountSource
): AdminStorageBucket {
  const objects = live?.objects ?? Number(row.object_count || 0);
  const sizeBytes = live?.sizeBytes ?? Number(row.size_bytes || 0);
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    region: normalizeStorageRegion(String(row.region || '')),
    regionLabel: regionLabel(String(row.region || '')),
    status: String(row.status || 'active'),
    publicAccess: Boolean(row.public_access),
    createdAt: row.created_at ? String(row.created_at) : '',
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
    objects,
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    countsSource,
  };
}

export function mapAdminObject(row: ObjectRow): AdminStorageObject {
  const sizeBytes = Number(row.size_bytes || 0);
  return {
    id: String(row.id || ''),
    key: String(row.object_key || ''),
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    contentType: String(row.content_type || 'application/octet-stream'),
    uploadedAt: row.uploaded_at ? String(row.uploaded_at) : '',
  };
}

export function bucketMatchesQuery(bucket: AdminStorageBucket, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = `${bucket.name} ${bucket.id} ${bucket.tenantId} ${bucket.ownerEmail} ${bucket.region} ${bucket.status}`.toLowerCase();
  return hay.includes(needle);
}

export function summarizeStorageBuckets(buckets: AdminStorageBucket[]) {
  return {
    buckets: buckets.length,
    objects: buckets.reduce((sum, b) => sum + b.objects, 0),
    sizeBytes: buckets.reduce((sum, b) => sum + b.sizeBytes, 0),
    sizeLabel: formatBytes(buckets.reduce((sum, b) => sum + b.sizeBytes, 0)),
    suspended: buckets.filter((b) => b.status.toLowerCase().includes('suspend')).length,
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
