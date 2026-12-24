import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  CONTAINER_STAFF_SELECT,
  CONTAINER_WORKLOAD_STAFF_SELECT,
  containersInventoryEmptyCopy,
  mapAdminNamespace,
  mapAdminWorkload,
  namespaceMatchesQuery,
  staffContainersBackendCopy,
  staffImageRef,
  staffQuotaNote,
  stripContainerSecrets,
  summarizeNamespaces,
} from '@/lib/admin/containersDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false, loopback: false };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin containers desk', () => {
  it('maps stored inventory without kubeconfigs, tokens, or a live fleet', () => {
    const namespace = mapAdminNamespace(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        name: 'analytics',
        namespace: 'analytics',
        display_name: 'Analytics',
        plan: 'starter',
        status: 'provisioning',
        node_count: 1,
        cpu_limit: '2',
        memory_limit: '4Gi',
        kubeconfig: 'apiVersion: v1\nclusters: []',
        k3s_bearer_token: 'secret-bearer-token',
        registry_password: 'pull-secret',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      idleProbe,
      'owner@example.com',
      ['user:pull-secret@ghcr.io/acme/api:1.2.3'],
      1,
    );
    expect(namespace.ownerEmail).toBe('owner@example.com');
    expect(namespace.namespace).toBe('analytics');
    expect(namespace.plan).toBe('starter');
    expect(namespace.imageSummary).toBe('ghcr.io/acme/api:1.2.3');
    expect(namespace.inventoryStatusLabel).toBe('Pending orchestrator');
    expect(namespace.runtimeStatusLabel).toBe('Orchestrator not attached');
    expect(namespace.pods).toBeNull();
    expect(namespace.cluster).toBeNull();
    expect(JSON.stringify(namespace)).not.toMatch(
      /kubeconfig|secret-bearer-token|pull-secret|k3s_bearer_token|registry_password/i,
    );
    expect(namespace).not.toHaveProperty('kubeconfig');
    expect(namespace).not.toHaveProperty('token');
  });

  it('searches across owner email, tenant, namespace, plan, and image', () => {
    const namespace = mapAdminNamespace(
      {
        id: 'abcd',
        name: 'checkout',
        namespace: 'checkout',
        tenant_id: 'tenant-9',
        plan: 'pro',
        status: 'active',
      },
      idleProbe,
      'buyer@example.com',
      ['ghcr.io/acme/pay:stable'],
      1,
    );
    expect(namespaceMatchesQuery(namespace, 'buyer@')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'tenant-9')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'checkout')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'pro')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'ghcr.io/acme/pay')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'missing')).toBe(false);
  });

  it('strips kubeconfig and registry secrets and omits them from the staff select', () => {
    expect(staffImageRef('user:s3cret@ghcr.io/acme/api:1')).toBe('ghcr.io/acme/api:1');
    expect(staffImageRef('ghcr.io/acme/api:1')).toBe('ghcr.io/acme/api:1');
    const cleaned = stripContainerSecrets({
      namespace: 'analytics',
      kubeconfig: 'apiVersion: v1',
      k3s_bearer_token: 'tok',
      registry_password: 'pw',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ namespace: 'analytics', tenant_id: 'u1' });
    expect(CONTAINER_STAFF_SELECT).not.toMatch(/kubeconfig|token|password|secret/i);
    expect(CONTAINER_WORKLOAD_STAFF_SELECT).toMatch(/image|requested_replicas/);
    expect(CONTAINER_WORKLOAD_STAFF_SELECT).not.toMatch(/kubeconfig|token|password/i);
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(containersInventoryEmptyCopy(false)).toMatchObject({
      title: 'No container namespaces',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(containersInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(containersInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeNamespaces([])).toMatchObject({ namespaces: 0, recorded: 0, pending: 0 });
  });

  it('reports orchestrator probe honesty and does not invent live pods', () => {
    const absent = staffContainersBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/does not run until K3S_API_URL is set/);
    expect(absent.detail).toMatch(/does not invent a k3s fleet/);
    const live = staffContainersBackendCopy({ configured: true, reachable: true, loopback: false });
    expect(live.fleet).toBe(false);
    expect(live.detail).toMatch(/does not prove pods are scheduled/);
    const waiting = mapAdminNamespace({ id: 'n1', namespace: 'edge', status: 'provisioning' }, idleProbe, '');
    expect(waiting.inventoryStatusLabel).toBe('Pending orchestrator');
    expect(waiting.pods).toBeNull();
    expect(staffQuotaNote(waiting)).toMatch(/not metered|inventory labels/);
    const workload = mapAdminWorkload(
      { id: 'w1', name: 'api', image: 'ghcr.io/acme/api:1', requested_replicas: 2, container_port: 8080 },
      idleProbe,
    );
    expect(workload.observedReplicas).toBeNull();
    expect(workload.availableReplicas).toBeNull();
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/containers/page.tsx');
    const desk = read('app/admin/components/containers-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-containers-inventory/);
    expect(adminRoute).toMatch(/CONTAINERS_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Container inventory could not be loaded/);
    expect(adminRoute).toMatch(/CONTAINER_STAFF_SELECT/);
    expect(adminRoute).toMatch(/probeOrchestrator/);
    expect(adminPage).toMatch(/ContainersDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-containers-inventory/);
    expect(desk).toMatch(/containersInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|kubectl|Raw row JSON|live pods are running/i);
    expect(canPerformAdminAction('ops_admin', 'list-containers-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-containers-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-containers-inventory')).toBe(false);
  });
});
