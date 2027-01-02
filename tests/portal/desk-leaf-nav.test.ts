import { describe, expect, it } from 'vitest';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { activeDeskLeafId, deskLeavesForPath, deskServiceForPath } from '@/lib/portal/desk-leaf-nav';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('portal desk leaf navigation', () => {
  it('keeps dedicated desk leaves on in-place hrefs', () => {
    for (const id of ['waf', 'pages', 'workers', 'tunnels', 'connectors'] as const) {
      const service = catalogServiceById(id);
      expect(service, id).toBeTruthy();
      const leaves = leavesForService(service!);
      expect(leaves[0]?.href).toBe(service!.href);
      for (const leaf of leaves.slice(1)) {
        expect(leaf.href).toBe(`${service!.href}/${leaf.id}`);
      }
    }
  });

  it('matches WAF, Pages, and Workers leaf paths to the owning desk', () => {
    expect(deskServiceForPath('/portal/cloud/waf/rules')?.id).toBe('waf');
    expect(deskServiceForPath('/portal/cloud/pages/deployments')?.id).toBe('pages');
    expect(deskServiceForPath('/portal/cloud/workers/bindings')?.id).toBe('workers');
    const waf = deskLeavesForPath('/portal/cloud/waf/events');
    expect(waf).toBeTruthy();
    expect(activeDeskLeafId('/portal/cloud/waf/events', waf!.leaves, null)).toBe('events');
    expect(activeDeskLeafId('/portal/cloud/pages', leavesForService(catalogServiceById('pages')!), null)).toBe('overview');
    expect(deskLeavesForPath('/portal/cloud/waf')).toBeTruthy();
    expect(deskLeavesForPath('/portal/cloud/pages/deployments')).toBeTruthy();
    expect(deskLeavesForPath('/portal/cloud/workers/bindings')).toBeTruthy();
    expect(deskLeavesForPath('/portal/cloud/tunnels/hostnames')).toBeTruthy();
    expect(deskLeavesForPath('/portal/connectors/replicas')).toBeTruthy();
    expect(activeDeskLeafId('/portal/cloud/tunnels/install', leavesForService(catalogServiceById('tunnels')!), null)).toBe('install');
    expect(deskLeavesForPath('/portal/marketplace/installs')).toBeTruthy();
    expect(deskLeavesForPath('/portal/desk/gateway')).toBeNull();
    expect(deskLeavesForPath('/portal/domains')).toBeNull();
    expect(deskLeavesForPath('/portal/cloud/ai')).toBeNull();
    expect(deskLeavesForPath('/portal/usage')).toBeNull();
    expect(deskLeavesForPath('/portal/profile')).toBeNull();
  });

  it('does not bounce dedicated overview pages with a second tab bar', () => {
    for (const file of [
      'app/(portal)/portal/cloud/pages/page.tsx',
      'app/(portal)/portal/cloud/workers/page.tsx',
      'app/(portal)/portal/cloud/queues/page.tsx',
      'app/(portal)/portal/cloud/containers/page.tsx',
    ]) {
      expect(read(file)).not.toMatch(/ConsoleTabs/);
    }
    expect(read('components/portal/leaves/LeafShell.tsx')).not.toMatch(/ConsoleTabs/);
    expect(read('components/portal/leaves/LeafShell.tsx')).not.toMatch(/Open \{contract\.label\} overview/);
    expect(read('components/portal/DeskLeafNav.tsx')).toMatch(/deskLeavesForPath/);
    expect(read('components/portal/desks/integration-appsConsole.tsx')).toMatch(/service\?\.existingDesk \? null/);
    expect(read('app/(portal)/portal/layout-client.tsx')).toMatch(/loadApps/);
    expect(read('components/portal/EntitlementGate.tsx')).toMatch(/account catalog/);
  });

  it('keeps shared leaf chrome recoverable', () => {
    const shell = read('components/portal/leaves/LeafShell.tsx');
    expect(shell).toMatch(/LeafLoadingPanel/);
    expect(shell).toMatch(/LeafErrorPanel/);
    expect(shell).toMatch(/Retry/);
    expect(read('hooks/use-product-leaf.ts')).toMatch(/refreshing/);
    expect(read('hooks/use-product-leaf.ts')).not.toMatch(/setPayload\(null\)/);
    expect(read('components/portal/leaves/QueuesLeaves.tsx')).toMatch(/useLeafGatewayConfirm/);
    expect(read('components/portal/leaves/ContainersLeaves.tsx')).toMatch(/useLeafGatewayConfirm/);
    expect(read('components/portal/leaves/StorageLeaves.tsx')).toMatch(/useLeafGatewayConfirm/);
    expect(read('components/portal/leaves/KvLeaves.tsx')).toMatch(/useLeafGatewayConfirm/);
    expect(read('components/portal/leaves/WorkersLeaves.tsx')).toMatch(/mutationError/);
    expect(read('components/portal/leaves/PagesLeaves.tsx')).toMatch(/mutationError/);
    expect(read('components/portal/leaves/DnsLeaves.tsx')).toMatch(/mutationError/);
    expect(read('app/(portal)/portal/cloud/git/page.tsx')).toMatch(/\/api\/cloud\/git/);
    expect(read('app/(portal)/portal/cloud/automation/page.tsx')).toMatch(/\/api\/cloud\/automation/);
    expect(read('hooks/use-product-leaf.ts')).toMatch(/result.status === 402/);
    expect(read('components/portal/leaves/QueuesLeaves.tsx')).not.toMatch(/Open the Queues overview/);
    expect(read('components/portal/leaves/ContainersLeaves.tsx')).not.toMatch(/Open the Containers overview/);
  });
});
