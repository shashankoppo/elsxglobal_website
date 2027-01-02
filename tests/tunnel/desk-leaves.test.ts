import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { activeDeskLeafId, deskLeavesForPath, deskServiceForPath } from '@/lib/portal/desk-leaf-nav';
import { channelForPath } from '@/lib/sync/channels';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('tunnel and connector desk leaves', () => {
  it('lists first-party tunnel console leaves on the tunnels desk', () => {
    const service = catalogServiceById('tunnels');
    expect(service).toBeTruthy();
    expect(leavesForService(service!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'hostnames',
      'private',
      'connectors',
      'access',
      'install',
      'logs',
      'settings',
    ]);
    expect(leavesForService(service!).find((leaf) => leaf.id === 'hostnames')?.href).toBe('/portal/cloud/tunnels/hostnames');
    expect(deskServiceForPath('/portal/cloud/tunnels/private')?.id).toBe('tunnels');
    const nav = deskLeavesForPath('/portal/cloud/tunnels/access');
    expect(nav).toBeTruthy();
    expect(activeDeskLeafId('/portal/cloud/tunnels/access', nav!.leaves, null)).toBe('access');
    expect(channelForPath('/portal/cloud/tunnels/logs')).toBe('desk.tunnels');
  });

  it('lists replica and install leaves on the connectors desk', () => {
    const service = catalogServiceById('connectors');
    expect(service).toBeTruthy();
    expect(leavesForService(service!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'replicas',
      'check-in',
      'health',
      'install',
      'settings',
    ]);
    expect(deskServiceForPath('/portal/connectors/replicas')?.id).toBe('connectors');
    expect(channelForPath('/portal/connectors/install')).toBe('desk.connectors');
  });

  it('mounts TunnelDetail editors on tunnel leaves and keeps the routes alias', () => {
    const leaves = read('components/portal/leaves/TunnelsLeaves.tsx');
    expect(leaves).toMatch(/TunnelDetail/);
    expect(leaves).toMatch(/hideTabs/);
    expect(leaves).toMatch(/useLeafGatewayConfirm/);
    expect(leaves).toMatch(/create_tunnel/);
    expect(leaves).toMatch(/if \(tokens\) throw new Error/);
    expect(leaves).toMatch(/rotate_token/);
    expect(leaves).toMatch(/initialTab/);
    expect(leaves).toMatch(/\/api\/portal\/tunnel-desk|TunnelDetail/);
    expect(leaves).toMatch(/DEFAULT_CONNECTOR_SERVICE|http:\/\/localhost:8080/);
    expect(leaves).not.toMatch(/LAN host/);
    expect(leaves).not.toMatch(/127\.0\.0\.1:8080/);

    const deskLeaf = read('app/(portal)/portal/cloud/tunnels/tunnels-desk-leaf.tsx');
    expect(deskLeaf).toMatch(/leaf === 'routes' \? 'hostnames'/);

    const detail = read('components/console/TunnelDetail.tsx');
    expect(detail).toMatch(/initialTab/);
    expect(detail).toMatch(/hideTabs/);
    expect(detail).toMatch(/Add public hostname/);
    expect(detail).toMatch(/Add private route/);
    expect(detail).toMatch(/label="Service"/);
    expect(detail).toMatch(/label="Hostname"/);
    expect(detail).toMatch(/Ingress config/);
    expect(detail).toMatch(/Check origin/);
    expect(detail).toMatch(/http:\/\/localhost:8080/);
    expect(detail).not.toMatch(/LAN host/);
    expect(detail).not.toMatch(/127\.0\.0\.1:8080/);
    expect(detail).not.toMatch(/label="Host"/);
    expect(detail).toMatch(/Issue client key/);
    expect(detail).toMatch(/TunnelRunbook/);
    expect(detail).toMatch(/No activity yet/);
    expect(detail).toMatch(/routesDirty/);
    expect(detail).toMatch(/editRoutes/);

    const overview = read('app/(portal)/portal/cloud/tunnels/page.tsx');
    expect(overview).toMatch(/hideTabs/);
    expect(overview).not.toMatch(/ConsoleTabs/);
    expect(overview).toMatch(/DEFAULT_CONNECTOR_SERVICE|http:\/\/localhost:8080/);
    expect(overview).toMatch(/Local URL/);
    expect(overview).toMatch(/useLeafGatewayConfirm/);
    expect(overview).not.toMatch(/LAN host/);
    expect(overview).not.toMatch(/Local port/);
    expect(overview).not.toMatch(/127\.0\.0\.1:8080/);
    expect(overview).not.toMatch(/onVerifyTier2=\{async \(\) => undefined\}/);

    const connectors = read('app/(portal)/portal/connectors/connectors-desk.tsx');
    expect(connectors).toMatch(/leaf === 'replicas'/);
    expect(connectors).toMatch(/leaf === 'install'/);
    expect(connectors).toMatch(/useLeafGatewayConfirm/);
    expect(connectors).toMatch(/DEFAULT_CONNECTOR_SERVICE|http:\/\/localhost:8080/);
    expect(connectors).not.toMatch(/LAN host/);
    expect(connectors).not.toMatch(/127\.0\.0\.1:8080/);
    expect(connectors).not.toMatch(/Cloudflare|AWS|GCP/);

    const registry = read('lib/modules/intelligence/handlerRegistry.ts');
    expect(registry).toMatch(/registerIntentHandler\('network', 'create_tunnel', routePersists\)/);
    expect(registry).toMatch(/registerIntentHandler\('network', 'rotate_token', routePersists\)/);
    expect(registry).toMatch(/persistTunnelRevoke/);
    expect(registry).toMatch(/delete_tunnel/);
  });
});
