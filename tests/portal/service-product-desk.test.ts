import { describe, expect, it } from 'vitest';
import { serviceProductDesk, serviceProductKind } from '@/lib/portal/serviceProductDesk';

describe('service product desks', () => {
  it('maps purchased cloud and hosting SKUs to product desks', () => {
    expect(serviceProductKind({ planId: 'db-starter' })).toBe('database');
    expect(serviceProductKind({ planId: 'dns-starter' })).toBe('dns');
    expect(serviceProductKind({ planId: 'wordpress-managed' })).toBe('wordpress');
    expect(serviceProductDesk({ id: 'svc-1', planId: 'tunnel-starter' }).portalHref).toBe('/portal/cloud/tunnels');
    expect(serviceProductDesk({ id: 'svc-2', planId: 'vps-standard' }).usesServerConsole).toBe(true);
    expect(serviceProductDesk({ id: 'svc-3', planId: 'shared-starter' }).usesServerConsole).toBe(false);
    expect(serviceProductDesk({ id: 'svc-3', planId: 'shared-starter' }).usesPanel).toBe(true);
    expect(serviceProductKind({ planId: 'ssl-dv-starter' })).toBe('ssl');
    expect(serviceProductKind({ planId: 'backup-daily' })).toBe('backup');
    expect(serviceProductDesk({ id: 'svc-4', planId: 'backup-daily' }).portalHref).toBe('/portal/support');
  });
});
