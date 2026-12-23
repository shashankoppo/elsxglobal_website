import { describe, expect, it } from 'vitest';
import {
  adminApiError,
  aggregateLiveCounts,
  bucketMatchesQuery,
  mapAdminBucket,
  mapAdminObject,
  stripStorageSecrets,
  summarizeStorageBuckets,
} from '@/lib/admin/storageDesk';

describe('admin storage desk', () => {
  it('prefers live object rows over stale catalog counters', () => {
    const live = aggregateLiveCounts([
      { bucket_id: 'b1', size_bytes: 100 },
      { bucket_id: 'b1', size_bytes: 50 },
    ]);
    const bucket = mapAdminBucket(
      { id: 'b1', name: 'assets', object_count: 99, size_bytes: 9999, tenant_id: 'u1', created_at: '2026-01-01' },
      live.get('b1'),
      'owner@example.com',
      'live'
    );
    expect(bucket.objects).toBe(2);
    expect(bucket.sizeBytes).toBe(150);
    expect(bucket.ownerEmail).toBe('owner@example.com');
    expect(bucket.countsSource).toBe('live');
  });

  it('searches across bucket name, owner email, and tenant id', () => {
    const bucket = mapAdminBucket(
      { id: 'abcd', name: 'invoices', tenant_id: 'tenant-9', status: 'active' },
      { objects: 0, sizeBytes: 0 },
      'buyer@example.com',
      'live'
    );
    expect(bucketMatchesQuery(bucket, 'buyer@')).toBe(true);
    expect(bucketMatchesQuery(bucket, 'tenant-9')).toBe(true);
    expect(bucketMatchesQuery(bucket, 'missing')).toBe(false);
  });

  it('strips credential-like fields and omits object bytes', () => {
    const cleaned = stripStorageSecrets({
      name: 'assets',
      secret_key_hash: 'abc',
      access_key_id: 'AKIA',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'assets', tenant_id: 'u1' });
    const object = mapAdminObject({
      id: 'o1',
      object_key: 'a/b.pdf',
      size_bytes: 12,
      content_type: 'application/pdf',
      uploaded_at: '2026-02-01',
    });
    expect(object.key).toBe('a/b.pdf');
    expect(object).not.toHaveProperty('etag');
    expect(object).not.toHaveProperty('bytes');
  });

  it('summarizes live inventory without inventing buckets', () => {
    const rows = [
      mapAdminBucket({ id: '1', name: 'a', status: 'active' }, { objects: 1, sizeBytes: 10 }, '', 'live'),
      mapAdminBucket({ id: '2', name: 'b', status: 'suspended' }, { objects: 0, sizeBytes: 0 }, '', 'live'),
    ];
    expect(summarizeStorageBuckets(rows)).toMatchObject({ buckets: 2, objects: 1, sizeBytes: 10, suspended: 1 });
    expect(adminApiError({ error: { message: 'Forbidden' } }, 'fallback')).toBe('Forbidden');
  });
});
