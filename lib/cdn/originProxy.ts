/** In-process origin cache for a stored CDN policy. Not a global PoP fleet. */

import { isLoopbackHost } from '@/lib/workers/inventory';

type CacheEntry = { expires: number; status: number; headers: Array<[string, string]>; body: Buffer };

const g = globalThis as unknown as { __vhCdnCache?: Map<string, CacheEntry> };
const cache = (g.__vhCdnCache ||= new Map());

export function originAllowed(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (isLoopbackHost(host) || host.endsWith('.local')) return null;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

export function purgeCdnCache(policyId: string) {
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(`${policyId}:`)) cache.delete(key);
  }
}

export async function proxyCdnOrigin(input: {
  policyId: string;
  originUrl: string;
  ttlSeconds: number;
  request: Request;
  path: string;
  skipCache?: boolean;
}): Promise<Response> {
  const origin = originAllowed(input.originUrl);
  if (!origin) {
    return Response.json({ error: 'This policy origin is not a public HTTP URL.' }, { status: 400 });
  }
  const target = new URL(input.path.replace(/^\//, ''), origin.toString().endsWith('/') ? origin : `${origin.toString()}/`);
  const cacheKey = `${input.policyId}:${input.request.method}:${target.toString()}`;
  const cacheStatus = (status: 'HIT' | 'MISS' | 'SKIP' | 'OSS') => {
    if (status === 'SKIP' || input.skipCache) {
      return { 'X-Vault-Cache': 'SKIP', 'Cache-Control': 'no-store', 'X-Vault-Cache-TTL': '0' };
    }
    return {
      'X-Vault-Cache': status,
      'Cache-Control': `public, max-age=${Math.max(0, Math.floor(input.ttlSeconds) || 0)}`,
      'X-Vault-Cache-TTL': String(Math.max(0, Math.floor(input.ttlSeconds) || 0)),
    };
  };
  if (!input.skipCache) {
    const { fetchThroughVarnish } = await import('@/lib/cdn/varnish');
    const ossHit = await fetchThroughVarnish({ origin, path: input.path, request: input.request });
    if (ossHit) {
      const body = Buffer.from(await ossHit.arrayBuffer());
      const headers: Array<[string, string]> = [];
      ossHit.headers.forEach((value, key) => {
        if (!['connection', 'transfer-encoding', 'content-encoding', 'content-length'].includes(key.toLowerCase())) {
          headers.push([key, value]);
        }
      });
      return new Response(new Uint8Array(body), {
        status: ossHit.status,
        headers: {
          ...Object.fromEntries(headers),
          ...cacheStatus((ossHit.headers.get('x-vault-cache') as 'OSS') || 'OSS'),
        },
      });
    }
  }
  const hit = input.skipCache ? undefined : cache.get(cacheKey);
  if (hit && hit.expires > Date.now() && input.request.method === 'GET') {
    return new Response(new Uint8Array(hit.body), {
      status: hit.status,
      headers: { ...Object.fromEntries(hit.headers), ...cacheStatus('HIT') },
    });
  }
  const upstream = await fetch(target, {
    method: input.request.method,
    headers: { Accept: input.request.headers.get('accept') || '*/*' },
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });
  const body = Buffer.from(await upstream.arrayBuffer());
  const headers: Array<[string, string]> = [];
  upstream.headers.forEach((value, key) => {
    if (!['connection', 'transfer-encoding', 'content-encoding', 'content-length'].includes(key.toLowerCase())) {
      headers.push([key, value]);
    }
  });
  if (!input.skipCache && input.request.method === 'GET' && upstream.ok && input.ttlSeconds > 0) {
    cache.set(cacheKey, {
      expires: Date.now() + Math.max(1, input.ttlSeconds) * 1000,
      status: upstream.status,
      headers,
      body,
    });
  }
  return new Response(new Uint8Array(body), {
    status: upstream.status,
    headers: { ...Object.fromEntries(headers), ...cacheStatus(input.skipCache ? 'SKIP' : 'MISS') },
  });
}
