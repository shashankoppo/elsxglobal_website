import { afterEach, describe, expect, it, vi } from 'vitest';
import { probeTunnelIngress } from '@/lib/tunnel/probe';

describe('tunnel ingress probe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not probe when FRP_SERVER_URL is unset', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const probe = await probeTunnelIngress({});
    expect(probe).toMatchObject({ configured: false, reachable: false });
    expect(probe.onlineNames.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('probes only the configured FRP admin endpoint', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ proxies: [{ name: 'office-ssh' }] }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const probe = await probeTunnelIngress({ FRP_SERVER_URL: 'https://frp.example.test' });
    expect(probe.configured).toBe(true);
    expect(probe.reachable).toBe(true);
    expect(probe.onlineNames.has('office-ssh')).toBe(true);
    expect(fetchMock).toHaveBeenCalled();
    const firstUrl = String((fetchMock.mock.calls[0] as unknown as [string] | undefined)?.[0] || '');
    expect(firstUrl).toMatch(/^https:\/\/frp\.example\.test\/api\/proxy\//);
    expect(firstUrl).not.toMatch(/localhost:7400|cloudflared/);
  });
});
