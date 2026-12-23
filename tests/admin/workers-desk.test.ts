import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  mapAdminWorker,
  sourcePreview,
  staffWorkersBackendCopy,
  stripWorkerSecrets,
  summarizeWorkers,
  workerMatchesQuery,
  workersInventoryEmptyCopy,
} from '@/lib/admin/workersDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false, loopback: false };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin workers desk', () => {
  it('maps stored inventory without inventing a live fleet or dumping source', () => {
    const worker = mapAdminWorker(
      {
        id: '11111111-1111-4111-8111-111111111111',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        name: 'auth-router',
        route_pattern: '/auth-router/*',
        script_code: 'export default { async fetch() { return new Response("ok"); } }',
        runtime: 'v8_isolate',
        status: 'running',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      idleProbe,
      'owner@example.com',
      { sourceHash: 'abc123' },
    );
    expect(worker.ownerEmail).toBe('owner@example.com');
    expect(worker.route).toBe('/auth-router/*');
    expect(worker.sourceBytes).toBeGreaterThan(0);
    expect(worker.sourcePreview).toBeNull();
    expect(worker.runtimeStatusLabel).toBe('Runtime unavailable');
    expect(JSON.stringify(worker)).not.toMatch(/script_code|workers\.dev|worldwide isolate fleet is live/i);
    expect(worker.requests24h).toBeNull();
  });

  it('searches across owner email, tenant, name, and planned route', () => {
    const worker = mapAdminWorker(
      {
        id: 'abcd',
        name: 'checkout-hook',
        tenant_id: 'tenant-9',
        route_pattern: 'pay.example.com/*',
        status: 'running',
      },
      idleProbe,
      'buyer@example.com',
    );
    expect(workerMatchesQuery(worker, 'buyer@')).toBe(true);
    expect(workerMatchesQuery(worker, 'tenant-9')).toBe(true);
    expect(workerMatchesQuery(worker, 'checkout-hook')).toBe(true);
    expect(workerMatchesQuery(worker, 'pay.example.com')).toBe(true);
    expect(workerMatchesQuery(worker, 'missing')).toBe(false);
  });

  it('strips source and credential-like fields and redacts preview secrets', () => {
    const cleaned = stripWorkerSecrets({
      name: 'auth-router',
      script_code: 'secret-source',
      api_key: 'tok',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'auth-router', tenant_id: 'u1' });
    expect(sourcePreview('const token = "super-secret";')).toMatch(/\[redacted\]/);
    expect(sourcePreview('x'.repeat(400)).endsWith('…')).toBe(true);
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(workersInventoryEmptyCopy(false)).toMatchObject({
      title: 'No workers',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(workersInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(workersInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeWorkers([])).toMatchObject({ workers: 0, recorded: 0, suspended: 0 });
  });

  it('reports workerd probe honesty and does not treat localhost as a fleet', () => {
    const absent = staffWorkersBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/not treated as a fleet/);
    const loopback = staffWorkersBackendCopy({ configured: true, reachable: true, loopback: true });
    expect(loopback.fleet).toBe(false);
    expect(loopback.detail).toMatch(/not a live isolate fleet/);
    const running = mapAdminWorker({ id: 'w1', name: 'edge', status: 'running' }, idleProbe, '');
    expect(running.runtimeStatusLabel).toBe('Runtime unavailable');
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/workers/page.tsx');
    const desk = read('app/admin/components/workers-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-workers-inventory/);
    expect(adminRoute).toMatch(/WORKERS_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Workers inventory could not be loaded/);
    expect(adminRoute).toMatch(/probeWorkerd/);
    expect(adminPage).toMatch(/WorkersDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-workers-inventory/);
    expect(desk).toMatch(/workersInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|Record deploy|workers\.dev/);
    expect(canPerformAdminAction('ops_admin', 'list-workers-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-workers-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-workers-inventory')).toBe(false);
  });
});
