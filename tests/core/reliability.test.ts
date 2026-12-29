import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resilientFetch } from '@/lib/http/resilientFetch';
import { ttlCache } from '@/lib/core/ttlCache';
import { isPostgrestUnavailable } from '@/lib/db/pgFallback';
import { isAdminReadAction } from '@/app/admin/components/admin-fetch';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resilient data transport', () => {
  it('retries a busy REST read and returns the recovered response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('busy', { status: 429 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await resilientFetch('http://gw/rest/v1/hosting_orders');
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never retries writes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('busy', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await resilientFetch('http://gw/rest/v1/hosting_orders', { method: 'POST', body: '{}' });
    expect(res.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats gateway throttling and upstream failures as unavailable', () => {
    expect(isPostgrestUnavailable({ code: 'GATEWAY_429', message: 'Gateway busy (HTTP 429)' })).toBe(true);
    expect(isPostgrestUnavailable({ message: '<title>429 Too Many Requests</title>' })).toBe(true);
    expect(isPostgrestUnavailable({ status: 502 })).toBe(true);
    expect(isPostgrestUnavailable({ code: '23505', message: 'duplicate key' })).toBe(false);
  });
});

describe('admin request policy', () => {
  it('only retries read actions', () => {
    expect(isAdminReadAction('stats')).toBe(true);
    expect(isAdminReadAction('get-orders')).toBe(true);
    expect(isAdminReadAction('approve-order')).toBe(false);
    expect(isAdminReadAction('refund-order')).toBe(false);
  });

  it('keeps the last good cached value when a refresh fails', async () => {
    const load = vi.fn().mockResolvedValueOnce('ok').mockRejectedValueOnce(new Error('down'));
    const get = ttlCache(load, 0);
    expect(await get()).toBe('ok');
    expect(await get()).toBe('ok');
  });
});

describe('platform wiring', () => {
  it('uses a liveness probe for the app container', () => {
    expect(read('docker-compose.yml')).toContain('/api/health/live');
  });

  it('does not cap the internal gateway at a per-visitor budget', () => {
    expect(read('supabase/gateway/nginx.conf')).not.toMatch(/rate=\d+r\/m/);
  });

  it('does not reconnect the live stream on every render', () => {
    expect(read('hooks/use-platform-bus.ts')).toContain('}, [enabled]);');
    expect(read('app/api/bus/stream/route.ts')).toContain('cancel()');
  });
});
