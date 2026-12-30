import { describe, expect, it } from 'vitest';
import {
  filterOpsResources,
  manageActionsFor,
  opsKindCounts,
  nextOpsActions,
  opsConsoleLeaksSecret,
  opsHealth,
  opsTopology,
  relatedOpsResources,
  resourceFromCloudRow,
  resourceFromService,
  searchOpsResources,
  CLOUD_INVENTORY_SOURCES,
} from '@/lib/portal/opsConsole';

describe('operations console catalog', () => {
  it('maps owned servers, domains, and mailboxes without credentials', () => {
    const server = resourceFromService({
      id: 'svc-1',
      plan_id: 'vps-standard',
      plan_name: 'VPS Standard',
      hostname: 'app.example',
      status: 'active',
      ip_address: '203.0.113.10',
      password: 'secret',
    });
    expect(server?.kind).toBe('compute');
    expect(server?.consoleHref).toBe('/portal/service/svc-1/console');
    expect(opsConsoleLeaksSecret(server)).toBe(false);
  });

  it('finds related products that share a hostname', () => {
    const server = resourceFromService({
      id: 'svc-1',
      plan_id: 'vps-standard',
      plan_name: 'VPS Standard',
      hostname: 'shop.example',
      domain: 'shop.example',
      status: 'active',
    })!;
    const mail = resourceFromService({
      id: 'svc-2',
      plan_id: 'email-starter',
      plan_name: 'Email Starter',
      domain: 'shop.example',
      status: 'active',
    })!;
    expect(relatedOpsResources([server, mail], server).map((row) => row.id)).toEqual(['svc-2']);
    expect(searchOpsResources([server, mail], 'email').map((row) => row.id)).toEqual(['svc-2']);
  });

  it('keeps paid cloud inventory on the matching desk', () => {
    const source = CLOUD_INVENTORY_SOURCES.find((row) => row.appId === 'storage')!;
    const bucket = resourceFromCloudRow(source, { id: 'b1', name: 'media', status: 'active' });
    expect(bucket?.href).toBe('/portal/cloud/storage');
    expect(nextOpsActions({ resources: [], unpaidInvoices: 1, openTickets: 0, pendingServices: 0 })[0]?.href).toBe('/portal/invoice');
  });

  it('rolls health, topology, and manage actions from owned rows', () => {
    const server = resourceFromService({
      id: 'svc-1',
      plan_id: 'vps-standard',
      plan_name: 'VPS Standard',
      hostname: 'shop.example',
      domain: 'shop.example',
      status: 'active',
    })!;
    const pending = resourceFromService({
      id: 'svc-3',
      plan_id: 'vps-standard',
      plan_name: 'VPS Standard',
      status: 'pending_provisioning',
    })!;
    expect(opsHealth([server, pending])).toMatchObject({ total: 2, active: 1, pending: 1 });
    expect(opsTopology([server]).some((node) => node.label === 'shop.example')).toBe(true);
    expect(filterOpsResources([server, pending], { status: 'pending' }).map((row) => row.id)).toEqual(['svc-3']);
    expect(manageActionsFor(server).some((action) => action.href === '/portal/service/svc-1/console')).toBe(true);
    expect(opsKindCounts([server, pending]).some((row) => row.kind === 'compute' && row.count === 2)).toBe(true);
    const storage = resourceFromService({
      id: 'svc-4',
      plan_id: 'storage-starter',
      plan_name: 'Storage Starter',
      status: 'active',
    });
    expect(storage?.kind).toBe('storage');
    expect(storage?.href).toBe('/portal/cloud/storage');
    expect(storage?.consoleHref).toBeUndefined();
  });
});
