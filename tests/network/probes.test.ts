import { describe, expect, it } from 'vitest';
import {
  blockedHost,
  healthFromProbes,
  parseHttpOrigin,
  parseTcpTarget,
  pickPoolOrigin,
  poolOrigins,
  probePatch,
  resolveDeskProbe,
} from '@/lib/network/probes';

describe('network desk probes', () => {
  it('blocks metadata, loopback, and private hosts', () => {
    expect(blockedHost('169.254.169.254')).toBe(true);
    expect(blockedHost('127.0.0.1')).toBe(true);
    expect(blockedHost('10.0.0.8')).toBe(true);
    expect(blockedHost('metadata.google.internal')).toBe(true);
    expect(blockedHost('example.com')).toBe(false);
  });

  it('parses public http origins and tcp host ports', () => {
    expect(parseHttpOrigin('https://example.com/health')?.host).toBe('example.com');
    expect(parseHttpOrigin('http://127.0.0.1/')).toBeNull();
    expect(parseTcpTarget('origin.example.com:8443')).toEqual({ host: 'origin.example.com', port: 8443 });
    expect(parseTcpTarget('origin.example.com', 443)).toEqual({ host: 'origin.example.com', port: 443 });
  });

  it('resolves desk probe targets from saved records only', () => {
    expect(resolveDeskProbe('load-balancing', { pool: 'a.example.com,b.example.com', healthPath: '/health' })).toMatchObject({
      mode: 'http',
      target: 'http://a.example.com/health',
    });
    expect(resolveDeskProbe('spectrum', { origin: 'origin.example.com', port: '22' })).toMatchObject({
      mode: 'tcp',
      target: 'origin.example.com',
      fallbackPort: 22,
    });
    expect(resolveDeskProbe('wan', { site: 'office', healthTarget: 'wan.example.com' })).toMatchObject({ mode: 'dns', target: 'wan.example.com' });
    expect(resolveDeskProbe('wan', { site: 'office' })).toMatchObject({ error: 'Save a health target before probing this site.' });
    expect(resolveDeskProbe('network-routes', { origin: 'origin.example.com', path: '/api' })).toMatchObject({
      mode: 'http',
      target: 'http://origin.example.com/api',
    });
    expect(resolveDeskProbe('dex', { target: 'example.com', testKind: 'dns' })).toMatchObject({ mode: 'dns', target: 'example.com' });
    expect(resolveDeskProbe('dex', { target: 'https://example.com', testKind: 'path' })).toMatchObject({ mode: 'http' });
  });

  it('derives health from probe results and never from timestamps', () => {
    expect(healthFromProbes([{ ok: true } as never, { ok: true } as never])).toBe('healthy');
    expect(healthFromProbes([{ ok: true } as never, { ok: false } as never])).toBe('degraded');
    expect(healthFromProbes([{ ok: false } as never])).toBe('unhealthy');
    const patch = probePatch({
      health: 'unhealthy',
      probe: {
        ok: false,
        mode: 'http',
        target: 'https://example.com/health',
        latencyMs: 12,
        probedAt: '2026-12-31T00:00:00.000Z',
        detail: 'HTTP 503 Service Unavailable',
        status: 503,
      },
    });
    expect(patch.lastProbeStatus).toBe('unhealthy');
    expect(patch.lastProbeDetail).toBe('HTTP 503 Service Unavailable');
    expect(patch.lastHealth).toBeUndefined();
  });

  it('picks the next pool origin in-process', () => {
    expect(poolOrigins({ pool: 'a.example.com, b.example.com' })).toEqual(['a.example.com', 'b.example.com']);
    const first = pickPoolOrigin({ pool: 'a.example.com,b.example.com' });
    expect('error' in first).toBe(false);
    if ('error' in first) return;
    expect(first.origin).toBe('a.example.com');
    expect(first.labeled).toMatch(/in-process/i);
    const second = pickPoolOrigin({ pool: 'a.example.com,b.example.com', lastPickIndex: '0' });
    expect('error' in second).toBe(false);
    if ('error' in second) return;
    expect(second.origin).toBe('b.example.com');
  });
});
