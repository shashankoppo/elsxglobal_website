import { describe, expect, it } from 'vitest';
import { CONTACT } from '@/lib/contact';
import {
  DEFAULT_TUNNEL_BASE_DOMAIN,
  FRP_RELEASES_URL,
  backendCopy,
  connectorInstallSteps,
  connectorServerHost,
  generateFrpcConfig,
  isInternalHost,
  maskedToken,
  observedStatus,
  parseProxyNames,
  publicHostname,
  publicTunnelUrl,
  DEFAULT_CONNECTOR_SERVICE,
  connectorLocalTarget,
  connectorOriginCopy,
  connectorServiceUrl,
  defaultConnectorOrigin,
  parseConnectorService,
  sanitizeConnectorOrigin,
  sanitizeProtocol,
  sanitizeSubdomain,
  sanitizeTarget,
  sanitizeTunnelName,
  statusLabel,
  tokenPrefix,
} from '@/lib/tunnel/inventory';
import { generateTunnelToken, hashTunnelToken } from '@/lib/tunnel/tokens';

describe('tunnel desk validation', () => {
  it('normalizes tunnel names and rejects unsafe identifiers', () => {
    expect(sanitizeTunnelName('Local Dev Backend')).toBe('local-dev-backend');
    expect(sanitizeTunnelName('app')).toBe('app');
    expect(sanitizeTunnelName('a')).toBeNull();
    expect(sanitizeTunnelName('../etc')).toBeNull();
    expect(sanitizeSubdomain('', 'office-api')).toBe('office-api');
    expect(sanitizeSubdomain('Stage Host', 'office-api')).toBe('stage-host');
    expect(sanitizeProtocol('TCP')).toBe('tcp');
    expect(sanitizeProtocol('smtp')).toBeNull();
  });

  it('parses local targets without inventing a default port service', () => {
    expect(sanitizeTarget('http://localhost:3000')).toEqual({
      target: 'http://localhost:3000',
      localIp: '127.0.0.1',
      localPort: 3000,
    });
    expect(sanitizeTarget('127.0.0.1:8080')?.localPort).toBe(8080);
    expect(sanitizeTarget('8080')).toEqual({
      target: 'http://localhost:8080',
      localIp: '127.0.0.1',
      localPort: 8080,
    });
    expect(sanitizeConnectorOrigin('8080')?.localPort).toBe(8080);
    expect(sanitizeConnectorOrigin('http://127.0.0.1:8080')?.localIp).toBe('127.0.0.1');
    expect(sanitizeConnectorOrigin('192.168.1.20:3000')?.localIp).toBe('192.168.1.20');
    expect(sanitizeConnectorOrigin('8.8.8.8:80')).toBeNull();
    expect(sanitizeConnectorOrigin('https://example.com')).toBeNull();
    expect(connectorLocalTarget(8080)).toBe('http://localhost:8080');
    expect(connectorOriginCopy('http://127.0.0.1:8080')).toBe('localhost:8080 on the connector');
    expect(DEFAULT_CONNECTOR_SERVICE).toBe('http://localhost:8080');
    expect(defaultConnectorOrigin()).toEqual({
      target: 'http://localhost:8080',
      localIp: '127.0.0.1',
      localPort: 8080,
    });
    expect(parseConnectorService('http://localhost:3000')?.localPort).toBe(3000);
    expect(parseConnectorService('tcp://localhost:22')?.localPort).toBe(22);
    expect(connectorServiceUrl('http://127.0.0.1:8080')).toBe('http://localhost:8080');
    expect(parseConnectorService('https://example.com')).toBeNull();
    expect(sanitizeTarget('file:///etc/passwd')).toBeNull();
    expect(sanitizeTarget('')).toBeNull();
  });

  it('hashes tokens and never treats a stored prefix as the full secret', () => {
    const token = generateTunnelToken();
    expect(token).toHaveLength(64);
    expect(hashTunnelToken(token)).toHaveLength(64);
    expect(hashTunnelToken(token)).toBe(hashTunnelToken(token));
    expect(hashTunnelToken(token)).not.toBe(token);
    expect(tokenPrefix(token)).toBe(token.slice(0, 8));
    expect(maskedToken(tokenPrefix(token))).toBe(`${token.slice(0, 8)}…`);
    expect(maskedToken(tokenPrefix(token))).not.toContain(token);
  });

  it('builds planned hostnames and frpc config without claiming a live fleet', () => {
    expect(publicHostname('office-api')).toBe(`office-api.${DEFAULT_TUNNEL_BASE_DOMAIN}`);
    expect(publicTunnelUrl('http', 'office-api')).toBe(`https://office-api.${DEFAULT_TUNNEL_BASE_DOMAIN}`);
    const config = generateFrpcConfig({
      name: 'office-api',
      protocol: 'http',
      subdomain: 'office-api',
      localIp: '127.0.0.1',
      localPort: 8080,
      token: 'shown-once-token',
      env: {},
    });
    expect(config).toContain('token = shown-once-token');
    expect(config).toContain(`server_addr = ${DEFAULT_TUNNEL_BASE_DOMAIN}`);
    expect(config).not.toContain('cloudflared');
    expect(connectorServerHost({ FRP_SERVER_URL: 'http://frps:7400' })).toBe(DEFAULT_TUNNEL_BASE_DOMAIN);
    expect(isInternalHost('frps')).toBe(true);
  });

  it('reports connector status only from an ingress probe', () => {
    const online = new Set(['office-api']);
    expect(
      observedStatus({
        stored: 'connected',
        name: 'office-api',
        ingressConfigured: true,
        ingressReachable: true,
        onlineNames: online,
      })
    ).toBe('online');
    expect(
      observedStatus({
        stored: 'connected',
        name: 'office-api',
        ingressConfigured: false,
        ingressReachable: false,
        onlineNames: new Set(),
      })
    ).toBe('provisioning');
    expect(statusLabel('provisioning', false, false)).toBe('Inventory only');
    expect(backendCopy(false, false).detail).toMatch(/localhost/);
    expect(parseProxyNames({ proxies: [{ name: 'office-api' }] })).toEqual(['office-api']);
  });

  it('uses public URLs and CONTACT for connector next steps', () => {
    const steps = connectorInstallSteps({ configured: false, reachable: false }).join('\n');
    expect(steps).toContain('/t/<name>/');
    expect(steps).toContain('customer hostnames');
    expect(steps).toContain('http://localhost:8080');
    expect(steps).toContain(CONTACT.email.support);
    expect(steps).toContain(CONTACT.website.main);
    expect(steps).not.toContain(CONTACT.phone.primary);
    expect(steps).not.toContain(FRP_RELEASES_URL);
  });
});
