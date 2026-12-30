import { describe, expect, it } from 'vitest';
import { inspectRequest } from '@/lib/waf/inspect';
import { inspectWithPreferredEngine } from '@/lib/waf/coraza';
import { minioAdapterConfigured } from '@/lib/storage/objectStore';
import { redisConfigured } from '@/lib/oss/redis';
import { varnishUrl } from '@/lib/cdn/varnish';
import { umamiConfig } from '@/lib/analytics/umami';
import { postalConfigured } from '@/lib/mail/postal';
import { consumeRateLimit, consumeRateLimitAsync, __resetRateLimitForTests } from '@/lib/http/rateLimit';

describe('OSS adapter fallbacks', () => {
  it('keeps the in-process WAF inspector when Coraza is unset', async () => {
    const previous = process.env.CORAZA_URL;
    delete process.env.CORAZA_URL;
    delete process.env.WAF_INSPECT_URL;
    const decision = await inspectWithPreferredEngine({
      url: 'https://www.elsxglobal.com/w/office/?q=1%3D1',
      mode: 'block',
      body: "or '1'='1'",
    });
    expect(decision.action).toBe('block');
    expect(inspectRequest({ url: 'https://example.com/', mode: 'detect' }).action).toBe('allow');
    if (previous) process.env.CORAZA_URL = previous;
  });

  it('treats a docker MinIO hostname as configured', () => {
    const previous = process.env.MINIO_ENDPOINT;
    process.env.MINIO_ENDPOINT = 'minio:9000';
    expect(minioAdapterConfigured()).toBe(true);
    process.env.MINIO_ENDPOINT = previous;
  });

  it('reports OSS selectors from env without requiring the services', () => {
    expect(typeof redisConfigured()).toBe('boolean');
    expect(typeof varnishUrl()).toBe('string');
    expect(umamiConfig()).toBeNull();
    expect(typeof postalConfigured()).toBe('boolean');
  });

  it('falls back to the process-local rate limiter when Valkey is absent', async () => {
    __resetRateLimitForTests();
    const previous = process.env.REDIS_URL;
    delete process.env.REDIS_URL;
    delete process.env.VALKEY_URL;
    expect(consumeRateLimit('oss-fallback', { limit: 1, windowMs: 60_000 }).ok).toBe(true);
    const second = await consumeRateLimitAsync('oss-fallback', { limit: 1, windowMs: 60_000 });
    expect(second.ok).toBe(false);
    if (previous) process.env.REDIS_URL = previous;
  });
});
