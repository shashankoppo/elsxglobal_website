import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { ADMIN_HUBS } from '@/lib/admin/navHubs';
import { NAV_PERMISSION, canAccessAdminPath } from '@/lib/admin/access';
import {
  catalogAdminDesks,
  catalogAdminHref,
  catalogAdminNavId,
  catalogInventoryEmptyCopy,
  catalogKindsForAdmin,
  catalogRecordMatchesQuery,
  mapAdminCatalogRecord,
  staffCatalogBackendCopy,
  stripCatalogSecrets,
} from '@/lib/admin/catalogDesk';
import { inventoryKinds } from '@/lib/portal/service-catalog';

const ROOT = process.cwd();
const EXPECTED = [
  'custom-hostnames', 'logs', 'traces', 'dashboards', 'durable-objects', 'workflows', 'browser-run', 'sandboxes',
  'workers-ai', 'ai-search', 'vectorize', 'agents', 'secrets', 'pipelines', 'artifacts', 'd1', 'hyperdrive',
  'images', 'stream', 'gateway', 'dex', 'casb', 'dlp', 'browser-isolation', 'load-balancing', 'spectrum', 'wan',
  'network-routes', 'ddos', 'bots', 'turnstile', 'ssl', 'page-shield', 'api-shield', 'rate-limiting',
  'security-center', 'abuse-reports', 'abuse-submit', 'abuse-mitigations', 'abuse-notifications',
  'monetization-gateway', 'monetization-policies', 'monetization-settlements', 'monetization-access',
  'threat-events', 'threat-indicators', 'threat-reports', 'threat-requirements', 'speed', 'cache-rules',
  'waiting-room', 'argo', 'snippets', 'lists', 'ip-lists', 'shared-rules', 'templates', 'webhooks',
  'log-export', 'audit-log', 'preferences',
];

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin catalog desks', () => {
  it('covers the 61 inventory kinds with staff routes and nav', () => {
    expect(inventoryKinds()).toEqual(EXPECTED);
    expect(catalogKindsForAdmin()).toHaveLength(61);
    expect(catalogAdminDesks()).toHaveLength(61);
    const ids = ADMIN_NAV.flatMap((section) => section.items.map((item) => item.id));
    expect(ids).toContain('catalog');
    expect(ids).toContain('workers');
    expect(ids).toContain('logs');
    expect(ids).toContain('catalog-logs');
    for (const kind of EXPECTED) {
      expect(ids).toContain(catalogAdminNavId(kind));
      expect(NAV_PERMISSION[catalogAdminNavId(kind)]).toBe('admin.read');
      expect(canAccessAdminPath('ops_admin', catalogAdminHref(kind))).toBe(true);
      expect(canAccessAdminPath('ops_admin', `${catalogAdminHref(kind)}detail`)).toBe(true);
    }
    expect(canAccessAdminPath('ops_admin', '/admin/logs/')).toBe(true);
    const hubbed = ADMIN_HUBS.flatMap((group) => group.hubs.flatMap((hub) => hub.items));
    expect(hubbed).toContain('catalog');
    expect(hubbed).toContain('catalog-logs');
    expect(read('app/admin/catalog/page.tsx')).toMatch(/catalogAdminDesks/);
    expect(read('app/admin/catalog/[kind]/page.tsx')).toMatch(/CatalogInventoryDesk/);
    expect(read('components/portal/CatalogDesk.tsx')).toMatch(/inventoryKind/);
  });

  it('maps stored rows without secrets or invented metrics', () => {
    const mapped = mapAdminCatalogRecord(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        kind: 'secrets',
        name: 'office-api',
        status: 'recorded',
        environment: 'production',
        metadata: { hash: 'abc', value: 'plain', hostname: 'app.example.com' },
        revision: 2,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
      'owner@example.com',
    );
    expect(mapped.ownerEmail).toBe('owner@example.com');
    expect(mapped.metadata).toEqual({ hostname: 'app.example.com' });
    expect(stripCatalogSecrets({ token: 'x', region: 'in' })).toEqual({ region: 'in' });
    expect(catalogRecordMatchesQuery(mapped, 'office')).toBe(true);
    expect(staffCatalogBackendCopy('Logs').metrics).toBe(false);
    expect(staffCatalogBackendCopy('Logs').fleet).toBe(false);
    expect(staffCatalogBackendCopy('Logs').detail).toMatch(/not a live edge fleet/);
    expect(catalogInventoryEmptyCopy(false).hint).toMatch(/Empty stays empty/);
    expect(catalogInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
  });
});
