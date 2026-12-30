import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizeBucketName, sanitizeObjectKey } from '@/lib/storage/objectKeys';
import { getStoredObject } from '@/lib/storage/objectStore';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { one } from '@/lib/zerotrust/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: { bucket: string; key?: string[] } }) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`storage-http:${ip}`, { limit: 120, windowMs: 60_000 });
  if (!limited.ok) return Response.json({ error: 'Too many requests. Retry shortly.' }, { status: 429 });
  const bucketName = sanitizeBucketName(context.params.bucket);
  const objectKey = sanitizeObjectKey((context.params.key || []).join('/'));
  if (!bucketName || !objectKey) return Response.json({ error: 'Object not found.' }, { status: 404 });
  try {
    const bucket = await one<{ id: string; tenant_id: string; name: string; public_access: boolean | null }>(
      `SELECT id, tenant_id, name, public_access FROM public.cloud_storage_buckets WHERE name = $1 LIMIT 1`,
      [bucketName],
    );
    if (!bucket || bucket.public_access !== true) {
      return Response.json({ error: 'Object not found.' }, { status: 404 });
    }
    const meta = await one<{ content_type: string | null }>(
      `SELECT content_type FROM public.cloud_storage_objects WHERE bucket_id = $1 AND object_key = $2 LIMIT 1`,
      [bucket.id, objectKey],
    );
    if (!meta) return Response.json({ error: 'Object not found.' }, { status: 404 });
    const stored = await getStoredObject({
      supabase: getServiceRoleClient(),
      tenantId: String(bucket.tenant_id),
      bucketName: bucket.name,
      objectKey,
    });
    if (!stored.ok) return Response.json({ error: 'The object could not be read.' }, { status: 503 });
    return new Response(new Uint8Array(stored.body), {
      status: 200,
      headers: {
        'Content-Type': meta.content_type || stored.contentType,
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch {
    return Response.json({ error: 'The object could not be reached.' }, { status: 503 });
  }
}
