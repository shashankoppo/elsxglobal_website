export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  MAX_OBJECT_BYTES,
  formatBytes,
  normalizeStorageRegion,
  regionLabel,
  sanitizeBucketName,
  sanitizeObjectKey,
} from '@/lib/storage/objectKeys';
import {
  adapterCopy,
  ensureAdapterBucket,
  getStoredObject,
  putStoredObject,
  removeAdapterBucket,
  removeStoredObject,
  resolveStorageAdapter,
} from '@/lib/storage/objectStore';

export interface Bucket {
  id: string;
  name: string;
  region: string;
  regionLabel: string;
  objects: number;
  sizeBytes: number;
  sizeGb: number;
  sizeLabel: string;
  publicAccess: boolean;
  created: string;
  status: string;
}

export interface StorageObjectRow {
  id: string;
  key: string;
  sizeBytes: number;
  sizeLabel: string;
  contentType: string;
  etag: string;
  uploadedAt: string;
}

export interface StorageCredential {
  id: string;
  accessKey: string;
  name: string;
  permissions: string;
  lastUsed: string;
}

type BucketRow = {
  id: string;
  tenant_id?: string | null;
  name: string;
  region?: string | null;
  object_count?: number | null;
  size_bytes?: number | null;
  public_access?: boolean | null;
  status?: string | null;
  created_at?: string | null;
};

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function mapBucket(row: BucketRow, live?: { objects: number; sizeBytes: number }): Bucket {
  const objects = live?.objects ?? Number(row.object_count || 0);
  const sizeBytes = live?.sizeBytes ?? Number(row.size_bytes || 0);
  return {
    id: row.id,
    name: row.name,
    region: normalizeStorageRegion(row.region),
    regionLabel: regionLabel(row.region),
    objects,
    sizeBytes,
    sizeGb: Number((sizeBytes / (1024 * 1024 * 1024)).toFixed(4)),
    sizeLabel: formatBytes(sizeBytes),
    publicAccess: Boolean(row.public_access),
    created: row.created_at ? new Date(row.created_at).toISOString() : '',
    status: row.status || 'active',
  };
}

async function ownedBucket(
  supabase: ReturnType<typeof createServerClient>,
  tenantIds: string | string[],
  key: string
) {
  const ids = Array.isArray(tenantIds) ? tenantIds : [tenantIds];
  const byId = /^[0-9a-f-]{36}$/i.test(key);
  let query = supabase.from('cloud_storage_buckets').select('*').in('tenant_id', ids);
  query = byId ? query.eq('id', key) : query.eq('name', key);
  return query.maybeSingle();
}

async function liveCounts(
  supabase: ReturnType<typeof createServerClient>,
  bucketId: string
): Promise<{ objects: number; sizeBytes: number }> {
  const { data } = await supabase
    .from('cloud_storage_objects')
    .select('size_bytes')
    .eq('bucket_id', bucketId);
  const rows = data || [];
  return {
    objects: rows.length,
    sizeBytes: rows.reduce((sum, row) => sum + Number(row.size_bytes || 0), 0),
  };
}

async function refreshBucketTotals(
  supabase: ReturnType<typeof createServerClient>,
  bucketId: string,
  tenantId: string
) {
  const counts = await liveCounts(supabase, bucketId);
  await supabase
    .from('cloud_storage_buckets')
    .update({
      object_count: counts.objects,
      size_bytes: counts.sizeBytes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bucketId)
    .eq('tenant_id', tenantId);
  return counts;
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>
): ActionIntent {
  return {
    intentId: crypto.randomUUID(),
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_admin'] },
    targetService: 'storage',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${Date.now()}_${resourceUri}`,
    createdAt: new Date().toISOString(),
  };
}

async function handleUpload(
  req: NextRequest,
  supabase: ReturnType<typeof createServerClient>,
  userId: string
) {
  const form = await req.formData();
  const bucketKey = String(form.get('bucket') || form.get('bucketId') || '');
  const file = form.get('file');
  const requestedKey = String(form.get('key') || '');
  if (!bucketKey) return err('BAD_REQUEST', 'Choose a bucket before uploading.', { status: 400 });
  if (!(file instanceof File)) return err('BAD_REQUEST', 'Attach a file to upload.', { status: 400 });
  if (file.size <= 0) return err('BAD_REQUEST', 'The selected file is empty.', { status: 400 });
  if (file.size > MAX_OBJECT_BYTES) {
    return err('BAD_REQUEST', `Objects in the portal browser are limited to ${formatBytes(MAX_OBJECT_BYTES)}.`, { status: 400 });
  }

  const objectKey = sanitizeObjectKey(requestedKey || file.name);
  if (!objectKey) return err('BAD_REQUEST', 'Object key may use letters, numbers, and . _ - / only.', { status: 400 });

  const ownerIds = await listCloudDeskOwnerIds(supabase, userId);
  const { data: bucket, error: bucketError } = await ownedBucket(supabase, ownerIds, bucketKey);
  if (bucketError) return err('PERSIST_FAILED', 'The bucket could not be read.', { status: 503 });
  if (!bucket) return err('NOT_FOUND', 'Bucket not found.', { status: 404 });
  const bucketTenant = String(bucket.tenant_id || userId);
  if (!(await callerMayOperateCloudOwner(supabase, userId, bucketTenant))) {
    return err('FORBIDDEN', 'Operator seat required to upload to this bucket.', { status: 403 });
  }
  if (String(bucket.status || 'active') === 'suspended') {
    return err('FORBIDDEN', 'This bucket is suspended.', { status: 403 });
  }

  const body = Buffer.from(await file.arrayBuffer());
  const contentType = file.type || 'application/octet-stream';
  const stored = await putStoredObject({
    supabase,
    tenantId: bucketTenant,
    bucketName: bucket.name,
    objectKey,
    body,
    contentType,
  });
  if (!stored.ok) return err('STORE_FAILED', stored.message, { status: 503 });

  const etag = crypto.createHash('md5').update(body).digest('hex');
  const { error: upsertError } = await supabase.from('cloud_storage_objects').upsert(
    {
      bucket_id: bucket.id,
      tenant_id: bucketTenant,
      object_key: objectKey,
      size_bytes: body.length,
      content_type: contentType,
      etag,
      storage_class: 'standard',
      uploaded_at: new Date().toISOString(),
    },
    { onConflict: 'bucket_id,object_key' }
  );
  if (upsertError) {
    await removeStoredObject({
      supabase,
      tenantId: bucketTenant,
      bucketName: bucket.name,
      objectKey,
    });
    return err('PERSIST_FAILED', 'The object metadata was not saved.', { status: 503 });
  }

  const counts = await refreshBucketTotals(supabase, bucket.id, bucketTenant);
  return ok({
    object: {
      key: objectKey,
      sizeBytes: body.length,
      sizeLabel: formatBytes(body.length),
      contentType,
      etag,
    },
    bucket: mapBucket(bucket, counts),
  });
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to view object storage.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'storage');
    if (unpaid) return unpaid;
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'storage')) {
      return err('FORBIDDEN', 'VaultStorage license is not active', { status: 403 });
    }
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    const { searchParams } = new URL(req.url);
    const bucketKey = searchParams.get('bucket') || searchParams.get('name') || searchParams.get('id');
    const downloadKey = searchParams.get('download') || searchParams.get('key');
    const prefix = searchParams.get('prefix') || '';
    const adapter = resolveStorageAdapter();
    const copy = adapterCopy(adapter);

    if (bucketKey && downloadKey) {
      const objectKey = sanitizeObjectKey(downloadKey);
      if (!objectKey) return err('BAD_REQUEST', 'Invalid object key.', { status: 400 });
      const { data: bucket, error } = await ownedBucket(supabase, ownerIds, bucketKey);
      if (error) return err('PERSIST_FAILED', 'The bucket could not be read.', { status: 503 });
      if (!bucket) return err('NOT_FOUND', 'Bucket not found.', { status: 404 });
      const bucketTenant = String(bucket.tenant_id || user.id);

      const { data: meta } = await supabase
        .from('cloud_storage_objects')
        .select('object_key, content_type')
        .eq('bucket_id', bucket.id)
        .eq('tenant_id', bucketTenant)
        .eq('object_key', objectKey)
        .maybeSingle();
      if (!meta) return err('NOT_FOUND', 'Object not found.', { status: 404 });

      const stored = await getStoredObject({
        supabase,
        tenantId: bucketTenant,
        bucketName: bucket.name,
        objectKey,
      });
      if (!stored.ok) return err('STORE_FAILED', stored.message, { status: 503 });

      return new NextResponse(new Uint8Array(stored.body), {
        status: 200,
        headers: {
          'Content-Type': meta.content_type || stored.contentType,
          'Content-Disposition': `attachment; filename="${objectKey.split('/').pop() || 'object'}"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const { data: dbBuckets, error } = await supabase
      .from('cloud_storage_buckets')
      .select('*')
      .in('tenant_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Buckets could not be read.', { status: 503 });

    const buckets: Bucket[] = [];
    for (const row of dbBuckets || []) {
      const counts = await liveCounts(supabase, row.id);
      buckets.push(mapBucket(row, counts));
    }

    let objects: StorageObjectRow[] = [];
    let activeBucket: Bucket | null = null;
    if (bucketKey) {
      const match = buckets.find((b) => b.id === bucketKey || b.name === bucketKey) || null;
      if (!match) return err('NOT_FOUND', 'Bucket not found.', { status: 404 });
      activeBucket = match;
      let query = supabase
        .from('cloud_storage_objects')
        .select('id, object_key, size_bytes, content_type, etag, uploaded_at')
        .eq('bucket_id', match.id)
        .in('tenant_id', ownerIds)
        .order('uploaded_at', { ascending: false })
        .limit(200);
      if (prefix) query = query.ilike('object_key', `${prefix}%`);
      const { data: objectRows, error: objectError } = await query;
      if (objectError) return err('PERSIST_FAILED', 'Objects could not be read.', { status: 503 });
      objects = (objectRows || []).map((row) => ({
        id: row.id,
        key: row.object_key,
        sizeBytes: Number(row.size_bytes || 0),
        sizeLabel: formatBytes(Number(row.size_bytes || 0)),
        contentType: row.content_type || 'application/octet-stream',
        etag: row.etag || '',
        uploadedAt: row.uploaded_at,
      }));
    }

    const { data: dbKeys } = await supabase
      .from('api_keys')
      .select('id, name, key_prefix, last_used_at')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });

    const credentials: StorageCredential[] = (dbKeys || []).map((k) => ({
      id: k.id,
      accessKey: k.key_prefix ? `${k.key_prefix}…` : k.id,
      name: k.name || 'Inventory key',
      permissions: 'Inventory only',
      lastUsed: k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'Never',
    }));

    const totalBytes = buckets.reduce((sum, b) => sum + b.sizeBytes, 0);
    const totalObjects = buckets.reduce((sum, b) => sum + b.objects, 0);

    return ok({
      adapter,
      adapterTitle: copy.title,
      adapterDetail: copy.detail,
      maxUploadBytes: MAX_OBJECT_BYTES,
      stats: {
        totalBuckets: buckets.length,
        totalObjects,
        totalBytes,
        totalSizeLabel: formatBytes(totalBytes),
      },
      buckets,
      objects,
      credentials,
      activeBucket,
    });
  } catch {
    return err('INTERNAL_ERROR', 'Storage could not be loaded.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage object storage.', { status: 401 });
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'storage')) {
      return err('FORBIDDEN', 'VaultStorage license is not active', { status: 403 });
    }

    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      return handleUpload(req, supabase, user.id);
    }

    const body = await req.json();
    const { action, bucket, name: rawName, options, intent } = body;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;

    if (intent) {
      return err('BAD_REQUEST', 'Submit storage actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'create_bucket') {
      const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockUnpaidCloudCreate(user, { category: 'object_storage' });
      if (blocked) return blocked;
    }

    if (action === 'create_bucket') {
      const name = sanitizeBucketName(bucket?.name || rawName || '');
      const region = normalizeStorageRegion(bucket?.region || body.region);
      const publicAccess = Boolean(bucket?.publicAccess ?? body.publicAccess ?? false);
      if (!name) {
        return err('BAD_REQUEST', 'Bucket name must be 3–63 lowercase letters, numbers, dots, or hyphens.', { status: 400 });
      }

      const gatewayResult = await processActionIntent(
        intentFor(user.id, 'create_bucket', `storage://bucket/${name}`, { name, region, publicAccess }),
        options
      );
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const bucketId = crypto.randomUUID();
      try {
        await ensureAdapterBucket(tenantId, name, region);
      } catch {
        /* inventory row still records the namespace */
      }

      const { error: insertError } = await supabase.from('cloud_storage_buckets').insert({
        id: bucketId,
        tenant_id: tenantId,
        name,
        region,
        public_access: publicAccess,
        cors_enabled: false,
        object_count: 0,
        size_bytes: 0,
        status: 'active',
        created_at: new Date().toISOString(),
      });
      if (insertError) {
        const duplicate = (insertError as { code?: string }).code === '23505';
        return err(
          duplicate ? 'CONFLICT' : 'PERSIST_FAILED',
          duplicate ? 'A bucket with that name already exists on this account.' : 'The bucket was not saved.',
          { status: duplicate ? 409 : 503 }
        );
      }

      return ok({
        status: 'executed',
        bucket: mapBucket({
          id: bucketId,
          name,
          region,
          public_access: publicAccess,
          created_at: new Date().toISOString(),
          status: 'active',
        }),
        gateway: gatewayResult,
      });
    }

    if (action === 'delete_object') {
      const bucketKey = String(bucket?.id || bucket?.name || body.bucketId || body.bucket || '');
      const objectKey = sanitizeObjectKey(String(body.key || body.objectKey || ''));
      if (!bucketKey || !objectKey) {
        return err('BAD_REQUEST', 'Bucket and object key are required.', { status: 400 });
      }
      const { data: existing, error } = await ownedBucket(supabase, ownerIds, bucketKey);
      if (error) return err('PERSIST_FAILED', 'The bucket could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Bucket not found.', { status: 404 });
      const objectTenant = String(existing.tenant_id || tenantId);
      if (!(await callerMayOperateCloudOwner(supabase, user.id, objectTenant))) {
        return err('FORBIDDEN', 'Operator seat required to delete this object.', { status: 403 });
      }

      const removed = await removeStoredObject({
        supabase,
        tenantId: objectTenant,
        bucketName: existing.name,
        objectKey,
      });
      if (!removed.ok) return err('STORE_FAILED', removed.message, { status: 503 });

      const { error: deleteError } = await supabase
        .from('cloud_storage_objects')
        .delete()
        .eq('bucket_id', existing.id)
        .eq('tenant_id', objectTenant)
        .eq('object_key', objectKey);
      if (deleteError) return err('PERSIST_FAILED', 'The object record was not deleted.', { status: 503 });

      const counts = await refreshBucketTotals(supabase, existing.id, objectTenant);
      return ok({ message: `Deleted ${objectKey}.`, bucket: mapBucket(existing, counts) });
    }

    if (action === 'delete_bucket') {
      const name = bucket?.name || rawName || body.name || body.id;
      if (!name) return err('BAD_REQUEST', 'Bucket name is required for deletion.', { status: 400 });

      const { data: existingBucket } = await ownedBucket(supabase, ownerIds, String(name));
      if (!existingBucket) return ok({ status: 'executed', message: 'Bucket already deleted.' });
      const bucketTenant = String(existingBucket.tenant_id || tenantId);
      if (!(await callerMayOperateCloudOwner(supabase, user.id, bucketTenant))) {
        return err('FORBIDDEN', 'Operator seat required to delete this bucket.', { status: 403 });
      }

      const counts = await liveCounts(supabase, existingBucket.id);
      if (counts.objects > 0 && !body.force) {
        return err('CONFLICT', 'Empty the bucket before deleting it, or confirm a forced delete.', { status: 409 });
      }

      const gatewayResult = await processActionIntent(
        intentFor(user.id, 'delete_bucket', `storage://bucket/${existingBucket.name}`, { name: existingBucket.name }),
        options
      );
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { data: objectRows } = await supabase
        .from('cloud_storage_objects')
        .select('object_key')
        .eq('bucket_id', existingBucket.id)
        .eq('tenant_id', bucketTenant);
      for (const row of objectRows || []) {
        await removeStoredObject({
          supabase,
          tenantId: bucketTenant,
          bucketName: existingBucket.name,
          objectKey: row.object_key,
        });
      }
      try {
        await removeAdapterBucket(bucketTenant, existingBucket.name);
      } catch {
        /* inventory delete still proceeds */
      }

      await supabase.from('cloud_storage_objects').delete().eq('bucket_id', existingBucket.id).eq('tenant_id', bucketTenant);
      const { error: deleteError } = await supabase
        .from('cloud_storage_buckets')
        .delete()
        .eq('id', existingBucket.id)
        .eq('tenant_id', bucketTenant);
      if (deleteError) return err('PERSIST_FAILED', 'The bucket was not deleted.', { status: 503 });
      return ok({ message: `Bucket ${existingBucket.name} deleted.`, gateway: gatewayResult });
    }

    if (action === 'create_credential') {
      const { minioAdapterConfigured } = await import('@/lib/storage/objectStore');
      if (!minioAdapterConfigured()) {
        return err(
          'NOT_IMPLEMENTED',
          'Live S3 access keys are issued only after an S3 adapter is published. Use portal upload for objects on this account.',
          { status: 501 }
        );
      }
      const { MinIOClient } = await import('@/lib/storage/minio');
      const minio = new MinIOClient();
      if (!(await minio.probeLive())) {
        return err('UNAVAILABLE', 'The S3 adapter is configured but did not answer a health probe.', { status: 503 });
      }
      const accessKey = `vh${crypto.randomBytes(8).toString('hex')}`;
      const secretKey = crypto.randomBytes(24).toString('hex');
      const minted = await minio.createScopedUser(accessKey, secretKey);
      if (!minted.success) {
        return err('UNAVAILABLE', 'The S3 adapter did not mint scoped credentials.', { status: 503 });
      }
      const name = String(body.name || 'scoped-s3').slice(0, 80);
      const { data: stored, error: keyError } = await supabase
        .from('api_keys')
        .insert({
          user_id: created.ownerId,
          name,
          key_prefix: accessKey.slice(0, 10),
          key_hash: crypto.createHash('sha256').update(secretKey).digest('hex'),
          scopes: ['storage:read', 'storage:write'],
        })
        .select('id')
        .maybeSingle();
      if (keyError) {
        return err('PERSIST_FAILED', 'The credential was minted but inventory was not saved.', { status: 503 });
      }
      return ok({
        credential: {
          id: stored?.id || null,
          accessKey,
          secretKey,
          name,
          permissions: 'tenant-scoped',
        },
        note: 'Store secretKey now — it is shown once. These keys talk to the configured S3 adapter, not a global CDN.',
      });
    }

    if (action === 'revoke_credential') {
      const { id } = body;
      if (!id) return err('BAD_REQUEST', 'Credential ID is required.', { status: 400 });
      const { error } = await supabase.from('api_keys').delete().eq('id', id).eq('user_id', user.id);
      if (error) return err('PERSIST_FAILED', 'The inventory key was not revoked.', { status: 503 });
      return ok({ message: 'Inventory key revoked.' });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The storage request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const name = searchParams.get('name') || searchParams.get('bucket') || searchParams.get('id');
    if (!name) return err('BAD_REQUEST', 'Bucket name or ID is required.', { status: 400 });

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a bucket.', { status: 401 });
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'storage')) {
      return err('FORBIDDEN', 'VaultStorage license is not active', { status: 403 });
    }

    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ action: 'delete_bucket', name, force: searchParams.get('force') === '1' }),
    });
    return POST(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The bucket could not be deleted.', { status: 500 });
  }
}
