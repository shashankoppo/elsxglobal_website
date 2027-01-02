import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  decodeHttpResponse,
  encodeHttpRequest,
  pickPublishedOrigin,
  pickPublishedRoute,
  relayPublicUrl,
  stripTunnelPrefix,
} from '@/lib/tunnel/publicHttp';
import { browserTunnelUrl } from '@/lib/tunnel/publicOrigin';
import { detectConnectorOs } from '@/lib/tunnel/connectorCommands';
import { attachOrigin, dropRelay, fromOrigin, listOrigins, noteOrigin, originCount, receive } from '@/lib/tunnel/relay';
import { exchangeHttpOverRelay } from '@/lib/tunnel/publicHttp';
import { parsePublicHostname, parseRoute } from '@/lib/tunnel/routes';
import { ingressConfig, publicHostnameUrl, tunnelCnameTarget } from '@/lib/tunnel/ingressCopy';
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
    expect(relayPublicUrl('office-api', { NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe(
      'https://www.elsxglobal.com/t/office-api/',
    );
    expect(relayPublicUrl('office-api', { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })).not.toMatch(/127\.0\.0\.1|localhost/);
    expect(browserTunnelUrl('office-api', 'http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000/t/office-api/');
    expect(browserTunnelUrl('office-api', 'https://www.elsxglobal.com')).toBe('https://www.elsxglobal.com/t/office-api/');
    expect(detectConnectorOs('Mozilla/5.0 (Windows NT 10.0)', 'Win32')).toBe('windows');
    expect(stripTunnelPrefix('/t/office-api/health', 'office-api')).toBe('/health');
    expect(stripTunnelPrefix('/t/office-api/', 'office-api')).toBe('/');
    expect(pickPublishedRoute('/api/users', [{ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' }])).toBe('api');
    expect(pickPublishedRoute('/health', [{ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' }])).toBe('default');
    expect(pickPublishedOrigin('/api/users', [{ name: 'api', host: '127.0.0.1', port: 3000, path: '/api' }], '127.0.0.1:8080')).toEqual({
      name: 'api',
      host: '127.0.0.1:3000',
    });
    expect(
      pickPublishedOrigin(
        '/api/users',
        [
          { name: 'site', host: '127.0.0.1', port: 8080, hostname: 'app.example.com' },
          { name: 'api', host: '127.0.0.1', port: 3000, hostname: 'app.example.com', path: '/api' },
        ],
        '127.0.0.1:8080',
        'app.example.com',
      ),
    ).toEqual({ name: 'api', host: '127.0.0.1:3000' });
    expect(
      pickPublishedOrigin(
        '/health',
        [{ name: 'site', host: '127.0.0.1', port: 8080, hostname: 'app.example.com' }],
        '127.0.0.1:9090',
        'app.example.com',
      ),
    ).toEqual({ name: 'site', host: '127.0.0.1:8080' });
    expect(publicHostnameUrl('app.example.com', '/api')).toBe('https://app.example.com/api');
    expect(tunnelCnameTarget({ NEXT_PUBLIC_SITE_URL: 'https://www.elsxglobal.com' })).toBe('www.elsxglobal.com');
    expect(tunnelCnameTarget({ NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe('www.elsxglobal.com');
    expect(ingressConfig({ name: 'office', publicUrl: 'https://www.elsxglobal.com/t/office/', target: 'http://localhost:8080', routes: [] })).toContain('"tunnel": "office"');
    expect(parsePublicHostname('https://app.example.com/path')).toBe('app.example.com');
    expect(parsePublicHostname('www.elsxglobal.com')).toBeNull();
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

  it('decodes a chunked origin response before publishing it', () => {
    const raw = Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\nb\r\norigin-ok /\r\n0\r\n\r\n');
    expect(decodeHttpResponse(raw)?.body.toString()).toBe('origin-ok /');
    expect(decodeHttpResponse(raw)?.headers.get('transfer-encoding')).toBeNull();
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
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'kubernetes', 'vh-tunnel-office')).toContain('kind: Secret');
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'docker', 'vh-tunnel-office')).toContain('host.docker.internal');
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'docker', 'vh-tunnel-office')).not.toContain('--network host');
    expect(connectorCommands('http://127.0.0.1:3000', 'tunnel', env, 'docker', 'vh-tunnel-office')).toContain('http://host.docker.internal:3000');
    expect(connectorCommands('http://127.0.0.1:3000', 'tunnel', env, 'docker', 'vh-tunnel-office')).not.toContain('127.0.0.1');
    expect(connectorStatusCommand('https://www.elsxglobal.com', env, 'linux')).toContain('vh-connect.mjs status');
    expect(connectorConfigFile('https://www.elsxglobal.com', 'tunnel', env)).toContain('"tunnel"');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'windows', 'vh-tunnel-office')).toContain('Register-ScheduledTask');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'windows', 'vh-tunnel-office')).toContain('LOCALAPPDATA');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'windows', 'vh-tunnel-office')).toContain('AtLogOn');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'macos', 'vh-tunnel-office')).toContain('LaunchAgents');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'linux', 'vh-tunnel-office')).toContain('systemctl');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'linuxuser', 'vh-tunnel-office')).toContain('systemctl --user');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'freebsd', 'vh-tunnel-office')).toContain('daemon -r');
    expect(serviceInstallCommands('https://www.elsxglobal.com', 'tunnel', env, 'docker', 'vh-tunnel-office')).toContain('docker compose');
    expect(connectorStatusCommand('https://www.elsxglobal.com', env, 'docker', 'vh-tunnel-office')).toContain('docker exec');
    expect(connectorStatusCommand('https://www.elsxglobal.com', env, 'kubernetes', 'vh-tunnel-office')).toContain('kubectl exec');
    expect(connectorCommands('http://127.0.0.1:3000', 'tunnel', env, 'kubernetes', 'vh-tunnel-office')).toContain('http://host.docker.internal:3000');
    expect(cleanupCommands('docker', 'vh-tunnel-office')).toContain('docker rm -f');
    expect(cleanupCommands('linuxuser', 'vh-tunnel-office')).toContain('systemctl --user');
    expect(connectorCommands('https://www.elsxglobal.com', 'tunnel', env, 'linux')).not.toMatch(/cloudflared|trycloudflare/i);
    const connector = readFileSync(resolve(process.cwd(), 'public/connectors/vh-connect.mjs'), 'utf8');
    expect(connector).toMatch(/--token <token> \[--tunnel <id>\]/);
    expect(connector).toMatch(/function originHeaders/);
    const relay = readFileSync(resolve(process.cwd(), 'app/api/tunnel-relay/route.ts'), 'utf8');
    expect(relay).toMatch(/loadTunnelByTokenHash/);
    expect(relay).toMatch(/originTokenOnly/);
  });

  it('accepts an optional public path on a published route', () => {
    expect(parseRoute({ name: 'api', host: '127.0.0.1', port: 8080, path: '/api' })).toEqual({
      name: 'api',
      host: '127.0.0.1',
      port: 8080,
      path: '/api',
    });
    expect(parseRoute({ name: 'api', host: '127.0.0.1', port: 8080, path: '../etc' })).toBeNull();
    expect(parseRoute({ name: 'api', port: 8080, path: '/api' })).toEqual({
      name: 'api',
      host: '127.0.0.1',
      port: 8080,
      path: '/api',
    });
    expect(parseRoute({ name: 'api', host: 'localhost', port: 3000 })).toEqual({
      name: 'api',
      host: '127.0.0.1',
      port: 3000,
    });
    expect(parseRoute({ name: 'nas', host: '192.168.1.20', port: 445 })).toEqual({
      name: 'nas',
      host: '192.168.1.20',
      port: 445,
    });
    expect(parseRoute({ name: 'web', host: 'example.com', port: 443 })).toBeNull();
    expect(parseRoute({ name: 'app', host: '127.0.0.1', port: 8080, hostname: 'app.example.com' })).toEqual({
      name: 'app',
      host: '127.0.0.1',
      port: 8080,
      hostname: 'app.example.com',
    });
    expect(parseRoute({ name: 'app', host: '127.0.0.1', port: 8080, hostname: 'www.elsxglobal.com' })).toBeNull();
  });
});
