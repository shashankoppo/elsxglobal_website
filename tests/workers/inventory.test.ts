import { describe, expect, it } from 'vitest';
import { CONTACT } from '@/lib/contact';
import {
  DEFAULT_WORKER_SCRIPT,
  MAX_SCRIPT_BYTES,
  backendCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isLoopbackRuntimeUrl,
  logsCopy,
  meterCopy,
  runtimeStatusLabel,
  sanitizeRoutePattern,
  sanitizeScript,
  sanitizeWorkerName,
  supportLine,
  workerdBaseUrl,
} from '@/lib/workers/inventory';

describe('workers desk inventory', () => {
  it('normalizes worker names and rejects unsafe identifiers', () => {
    expect(sanitizeWorkerName('Auth Router')).toBe('auth-router');
    expect(sanitizeWorkerName('api')).toBe('api');
    expect(sanitizeWorkerName('a')).toBeNull();
    expect(sanitizeWorkerName('../etc')).toBeNull();
  });

  it('stores planned routes and source without inventing a live hostname', () => {
    expect(sanitizeRoutePattern('', 'auth-router')).toBe('/auth-router/*');
    expect(sanitizeRoutePattern('api.example.com/*', 'auth-router')).toBe('api.example.com/*');
    expect(sanitizeRoutePattern('bad route', 'auth-router')).toBeNull();
    expect(sanitizeRoutePattern('../etc', 'auth-router')).toBeNull();
    expect(sanitizeScript(undefined)).toBe(DEFAULT_WORKER_SCRIPT);
    expect(sanitizeScript('export default {}')).toBe('export default {}');
    expect(sanitizeScript('x'.repeat(MAX_SCRIPT_BYTES + 1))).toBeNull();
  });

  it('does not treat a missing or loopback workerd URL as a global fleet', () => {
    expect(workerdBaseUrl({})).toBeNull();
    expect(workerdBaseUrl({ WORKERD_API_URL: 'http://localhost:8787' })).toBe('http://localhost:8787');
    expect(isLoopbackRuntimeUrl('http://localhost:8787')).toBe(true);
    expect(isLoopbackRuntimeUrl('http://127.0.0.1:8787')).toBe(true);
    expect(isLoopbackRuntimeUrl('https://workers.example.com')).toBe(false);

    const absent = backendCopy({ configured: false, reachable: false, loopback: false });
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/not treated as a fleet/);
    expect(absent.detail).not.toMatch(/<30s|worldwide isolate fleet is live|Cloudflare Workers parity is/i);

    const loopback = backendCopy({ configured: true, reachable: true, loopback: true });
    expect(loopback.fleet).toBe(false);
    expect(loopback.detail).toMatch(/not a live global isolate fleet/);
    expect(runtimeStatusLabel({ configured: false, reachable: false, loopback: false }, 'running')).toBe(
      'Runtime unavailable',
    );
    expect(runtimeStatusLabel({ configured: true, reachable: true, loopback: true }, 'suspended')).toBe(
      'Runtime suspend pending',
    );
  });

  it('keeps request meters empty and uses CONTACT for support copy', () => {
    expect(inventoryStatus('suspended')).toBe('suspended');
    expect(inventoryStatusLabel('running')).toBe('Recorded in inventory');
    expect(meterCopy().requests24h).toBeNull();
    expect(meterCopy().detail).toMatch(/not a request meter/);
    expect(logsCopy(false).collected).toBe(false);
    expect(logsCopy(false).detail).toMatch(/does not invent/);
    expect(supportLine()).toContain(CONTACT.email.support);
    expect(supportLine()).toContain(CONTACT.website.main);
  });
});
