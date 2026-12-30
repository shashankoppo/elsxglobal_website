import { describe, expect, it } from 'vitest';
import {
  decodeHttpResponse,
  encodeHttpRequest,
  pickPublishedOrigin,
  pickPublishedRoute,
  relayPublicUrl,
  stripTunnelPrefix,
} from '@/lib/tunnel/publicHttp';
import { attachOrigin, dropRelay, fromOrigin, listOrigins, noteOrigin, originCount, receive } from '@/lib/tunnel/relay';
import { exchangeHttpOverRelay } from '@/lib/tunnel/publicHttp';
import { parseRoute } from '@/lib/tunnel/routes';
import {
  cleanupCommands,
  connectorCommands,
  connectorConfigFile,
  connectorStatusCommand,
  serviceInstallCommands,
} from '@/lib/tunnel/connectorCommands';

describe('tunnel public ingress', () => {
  it('builds a deployment public URL and strips the tunnel prefix', () => {
    expect(relayPublicUrl('office-api', { NEXT_PUBLIC_SITE_URL: 'https://www.elsxglobal.com' })).toBe(
      'https://www.elsxglobal.com/t/office-api/',
    );
    expect(stripTunnelPrefix('/t/office-api/health', 'office-api')).toBe('/health');
    expect(pickPublishedRoute('/api/users', [{ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' }])).toBe('api');
    expect(pickPublishedRoute('/health', [{ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' }])).toBe('default');
    expect(pickPublishedOrigin('/api/users', [{ name: 'api', host: '127.0.0.1', port: 3000, path: '/api' }], '127.0.0.1:8080')).toEqual({
      name: 'api',
      host: '127.0.0.1:3000',
    });
  });

  it('round-trips an HTTP request through the relay', async () => {
    const tunnelId = 'http-tunnel';
    attachOrigin(tunnelId, 'origin-peer-http01');
    const pending = exchangeHttpOverRelay(
      tunnelId,
      'default',
      encodeHttpRequest({
        method: 'GET',
        path: '/health',
        headers: new Headers({ accept: 'text/plain' }),
        body: Buffer.alloc(0),
        host: '127.0.0.1:8080',
      }),
      new Set(['default']),
    );
    const opened = await receive(tunnelId, 'origin', 'origin-peer-http01', 50);
    expect(opened?.some((frame) => frame.t === 'open')).toBe(true);
    fromOrigin(tunnelId, 'origin-peer-http01', [
      { t: 'data', s: opened?.find((frame) => frame.t === 'open')?.s || 'missing1', d: Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\n\r\nok').toString('base64') },
      { t: 'close', s: opened?.find((frame) => frame.t === 'open')?.s || 'missing1' },
    ]);
    const raw = await pending;
    expect(decodeHttpResponse(raw)).toMatchObject({ status: 200 });
    expect(decodeHttpResponse(raw)?.body.toString()).toBe('ok');
    dropRelay(tunnelId);
  });

  it('keeps more than one origin replica on the same tunnel', () => {
    attachOrigin('replica-tunnel', 'origin-peer-aaaa');
    attachOrigin('replica-tunnel', 'origin-peer-bbbb');
    noteOrigin('replica-tunnel', 'origin-peer-aaaa', { hostname: 'origin-a', version: '2.0.0', platform: 'linux-x64' });
    expect(originCount('replica-tunnel')).toBe(2);
    expect(listOrigins('replica-tunnel').map((row) => row.hostname)).toContain('origin-a');
    dropRelay('replica-tunnel');
  });

  it('builds install, status, config, and cleanup commands for each connector OS', () => {
    const env = { VH_TUNNEL: '11111111-1111-4111-8111-111111111111', VH_TOKEN: 'shown-once-token' };
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'kubernetes', 'vh-tunnel-office')).toContain('kind: Deployment');
    expect(connectorStatusCommand('https://www.elsxglobal.com', env, 'linux')).toContain('vh-connect.mjs status');
    expect(connectorConfigFile('https://www.elsxglobal.com', 'tunnel', env)).toContain('"tunnel"');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'windows', 'vh-tunnel-office')).toContain('Register-ScheduledTask');
    expect(cleanupCommands('docker', 'vh-tunnel-office')).toContain('docker rm -f');
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'linux')).not.toMatch(/cloudflared|trycloudflare/i);
  });

  it('accepts an optional public path on a published route', () => {
    expect(parseRoute({ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' })).toEqual({
      name: 'api',
      host: '127.0.0.1',
      port: 8080,
      path: '/api',
    });
    expect(parseRoute({ name: 'api', host: '127.0.0.1', port: 8080, path: '../etc' })).toBeNull();
  });
});
