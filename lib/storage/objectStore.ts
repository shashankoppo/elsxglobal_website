import { MinIOClient } from '@/lib/storage/minio';
import { PLATFORM_OBJECT_BUCKET, platformObjectPath } from '@/lib/storage/objectKeys';

export function minioAdapterConfigured(): boolean {
  const endpoint = String(process.env.MINIO_ENDPOINT || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (!endpoint) return false;
  return true;
}

export async function resolveStorageAdapterLive(): Promise<StorageAdapter> {
  if (!minioAdapterConfigured()) return 'platform';
  try {
    const minio = new MinIOClient();
    if (await minio.probeLive()) return 'minio';
  } catch {
    /* platform file store remains the fallback */
  }
  return 'platform';
}

export type StorageAdapter = 'minio' | 'platform';

type StorageClient = {
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        body: Buffer,
        opts?: { contentType?: string; upsert?: boolean }
      ) => Promise<{ error: { message: string } | null }>;
      download: (path: string) => Promise<{ data: Blob | null; error: { message: string } | null }>;
      remove: (paths: string[]) => Promise<{ error: { message: string } | null }>;
    };
  };
};

export function resolveStorageAdapter(): StorageAdapter {
  return minioAdapterConfigured() ? 'minio' : 'platform';
}

export function adapterCopy(adapter: StorageAdapter): { title: string; detail: string } {
  if (adapter === 'minio') {
    return {
      title: 'MinIO object store configured',
      detail: 'Portal upload prefers MinIO when the health probe answers. The platform file store remains the fallback. This is not a global CDN.',
    };
  }
  return {
    title: 'Platform file store',
    detail:
      'Object bytes are stored on this deployment’s file store and served only to the signed-in owner. A public S3 endpoint is not published.',
  };
}

function minioBucketName(tenantId: string, bucketName: string): string {
  const tenant = tenantId.replace(/-/g, '').slice(0, 12);
  return `vh${tenant}-${bucketName}`.slice(0, 63);
}

export async function putStoredObject(opts: {
  supabase: StorageClient;
  tenantId: string;
  bucketName: string;
  objectKey: string;
  body: Buffer;
  contentType: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const adapter = await resolveStorageAdapterLive();
  if (adapter === 'minio') {
    const minio = new MinIOClient();
    const result = await minio.putObject(
      minioBucketName(opts.tenantId, opts.bucketName),
      opts.objectKey,
      opts.body,
      opts.contentType
    );
    if (result.success) return { ok: true };
  }

  const path = platformObjectPath(opts.tenantId, opts.bucketName, opts.objectKey);
  const { error } = await opts.supabase.storage.from(PLATFORM_OBJECT_BUCKET).upload(path, opts.body, {
    contentType: opts.contentType,
    upsert: true,
  });
  if (error) {
    return { ok: false, message: 'The file store could not save this object. Operations may still need to apply storage policies.' };
  }
  return { ok: true };
}

export async function getStoredObject(opts: {
  supabase: StorageClient;
  tenantId: string;
  bucketName: string;
  objectKey: string;
}): Promise<{ ok: true; body: Buffer; contentType: string } | { ok: false; message: string }> {
  const adapter = await resolveStorageAdapterLive();
  if (adapter === 'minio') {
    const minio = new MinIOClient();
    const result = await minio.getObject(minioBucketName(opts.tenantId, opts.bucketName), opts.objectKey);
    if (result.success && result.data) {
      return { ok: true, body: result.data.body, contentType: result.data.contentType };
    }
  }

  const path = platformObjectPath(opts.tenantId, opts.bucketName, opts.objectKey);
  const { data, error } = await opts.supabase.storage.from(PLATFORM_OBJECT_BUCKET).download(path);
  if (error || !data) {
    return { ok: false, message: 'The object bytes were not found in the file store.' };
  }
  const body = Buffer.from(await data.arrayBuffer());
  return { ok: true, body, contentType: data.type || 'application/octet-stream' };
}

export async function removeStoredObject(opts: {
  supabase: StorageClient;
  tenantId: string;
  bucketName: string;
  objectKey: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const adapter = await resolveStorageAdapterLive();
  if (adapter === 'minio') {
    const minio = new MinIOClient();
    const result = await minio.deleteObject(minioBucketName(opts.tenantId, opts.bucketName), opts.objectKey);
    if (result.success) return { ok: true };
  }

  const path = platformObjectPath(opts.tenantId, opts.bucketName, opts.objectKey);
  const { error } = await opts.supabase.storage.from(PLATFORM_OBJECT_BUCKET).remove([path]);
  if (error) {
    return { ok: false, message: 'The file store could not delete this object.' };
  }
  return { ok: true };
}

export async function ensureAdapterBucket(tenantId: string, bucketName: string, region: string): Promise<void> {
  if ((await resolveStorageAdapterLive()) !== 'minio') return;
  const minio = new MinIOClient();
  await minio.createBucket(minioBucketName(tenantId, bucketName), region);
}

export async function removeAdapterBucket(tenantId: string, bucketName: string): Promise<void> {
  if ((await resolveStorageAdapterLive()) !== 'minio') return;
  const minio = new MinIOClient();
  await minio.deleteBucket(minioBucketName(tenantId, bucketName));
}
