import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  TUNNEL_STAFF_SELECT,
  mapAdminTunnel,
  staffTunnelsBackendCopy,
  stripTunnelSecrets,
  summarizeTunnels,
  tunnelMatchesQuery,
  tunnelsInventoryEmptyCopy,
} from '@/lib/admin/tunnelsDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false, onlineNames: new Set<string>() };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin tunnels desk', () => {
  it('maps stored inventory without tokens, hashes, or a live fleet', () => {
    const tunnel = mapAdminTunnel(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        name: 'office-ssh',
        subdomain: 'office-ssh',
        protocol: 'tcp',
        local_port: 22,
        remote_port: 22001,
        status: 'provisioning',
        target: 'http://127.0.0.1:22',
        public_url: 'tunnel.example.test:22001',
        token: 'plaintext-secret-token-value',
        token_hash: 'abc123hashdeadbeef',
        token_prefix: 'abcdef12',
        frpc_config: 'token = plaintext-secret-token-value',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      idleProbe,
      'owner@example.com',
    );
    expect(tunnel.ownerEmail).toBe('owner@example.com');
    expect(tunnel.name).toBe('office-ssh');
    expect(tunnel.statusLabel).toBe('Inventory only');
    expect(JSON.stringify(tunnel)).not.toMatch(
      /plaintext-secret-token-value|abc123hashdeadbeef|abcdef12|token_hash|frpc_config|cloudflared|trycloudflare/i,
    );
    expect(tunnel).not.toHaveProperty('token');
    expect(tunnel).not.toHaveProperty('tokenHash');
    expect(tunnel).not.toHaveProperty('token_hash');
  });

  it('searches across owner email, tenant, tunnel name, and hostname', () => {
    const tunnel = mapAdminTunnel(
      {
        id: 'abcd',
        name: 'checkout-hook',
        tenant_id: 'tenant-9',
        subdomain: 'pay',
        protocol: 'https',
        status: 'offline',
      },
      idleProbe,
      'buyer@example.com',
    );
    expect(tunnelMatchesQuery(tunnel, 'buyer@')).toBe(true);
    expect(tunnelMatchesQuery(tunnel, 'tenant-9')).toBe(true);
    expect(tunnelMatchesQuery(tunnel, 'checkout-hook')).toBe(true);
    expect(tunnelMatchesQuery(tunnel, 'pay.')).toBe(true);
    expect(tunnelMatchesQuery(tunnel, 'missing')).toBe(false);
  });

  it('strips token material and omits it from the staff select', () => {
    const cleaned = stripTunnelSecrets({
      name: 'office-ssh',
      token: 'plain',
      token_hash: 'hash',
      token_prefix: 'abcd1234',
      frpc_config: 'token = plain',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'office-ssh', tenant_id: 'u1' });
    expect(TUNNEL_STAFF_SELECT).not.toMatch(/token|frpc_config/i);
    expect(TUNNEL_STAFF_SELECT).toMatch(/hostname|subdomain|target/);
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(tunnelsInventoryEmptyCopy(false)).toMatchObject({
      title: 'No tunnels',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(tunnelsInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(tunnelsInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeTunnels([])).toMatchObject({ tunnels: 0, online: 0, waiting: 0 });
  });

  it('reports FRP probe honesty and does not invent a connector fleet', () => {
    const absent = staffTunnelsBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/does not run until FRP_SERVER_URL is set/);
    expect(absent.detail).toMatch(/does not invent a connector fleet/);
    const live = staffTunnelsBackendCopy({ configured: true, reachable: true });
    expect(live.fleet).toBe(false);
    expect(live.detail).toMatch(/not a live global PoP fleet/);
    const waiting = mapAdminTunnel({ id: 't1', name: 'edge', status: 'provisioning' }, idleProbe, '');
    expect(waiting.statusLabel).toBe('Inventory only');
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/tunnels/page.tsx');
    const desk = read('app/admin/components/tunnels-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-tunnels-inventory/);
    expect(adminRoute).toMatch(/TUNNELS_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Tunnel inventory could not be loaded/);
    expect(adminRoute).toMatch(/TUNNEL_STAFF_SELECT/);
    expect(adminRoute).toMatch(/probeTunnelIngress/);
    expect(adminPage).toMatch(/TunnelsDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-tunnels-inventory/);
    expect(desk).toMatch(/tunnelsInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|cloudflared|trycloudflare|Raw row JSON/);
    expect(canPerformAdminAction('ops_admin', 'list-tunnels-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-tunnels-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-tunnels-inventory')).toBe(false);
  });
});
