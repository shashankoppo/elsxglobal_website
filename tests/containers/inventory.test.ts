import { describe, expect, it } from 'vitest';
import {
  ORCHESTRATOR_ABSENT,
  catalogPlans,
  inventoryStatus,
  inventoryStatusLabel,
  isLoopbackOrchestratorUrl,
  k3sBaseUrl,
  logsCopy,
  meterCopy,
  runtimeStatusLabel,
  sanitizeContainerPort,
  sanitizeImageRef,
  sanitizeNamespaceName,
  sanitizeRequestedReplicas,
  sanitizeWorkloadName,
  workloadsCopy,
} from '@/lib/containers/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

describe('containers inventory', () => {
  it('normalizes namespace and workload names and rejects unsafe identifiers', () => {
    expect(sanitizeNamespaceName('Analytics Backend')).toBe('analytics-backend');
    expect(sanitizeNamespaceName('a')).toBeNull();
    expect(sanitizeNamespaceName('../etc')).toBeNull();
    expect(sanitizeWorkloadName('api/server')).toBeNull();
    expect(sanitizeWorkloadName('web-api')).toBe('web-api');
  });

  it('validates image refs, requested replicas, and ports without treating them as live', () => {
    expect(sanitizeImageRef('ghcr.io/acme/api:1.2.3')).toBe('ghcr.io/acme/api:1.2.3');
    expect(sanitizeImageRef('bad image')).toBeNull();
    expect(sanitizeRequestedReplicas('')).toBeUndefined();
    expect(sanitizeRequestedReplicas(2)).toBe(2);
    expect(sanitizeRequestedReplicas(0)).toBeNull();
    expect(sanitizeRequestedReplicas(21)).toBeNull();
    expect(sanitizeContainerPort(8080)).toBe(8080);
    expect(sanitizeContainerPort(70000)).toBeNull();
  });

  it('does not treat inventory rows as a live cluster or published metrics', () => {
    expect(k3sBaseUrl({})).toBeNull();
    expect(k3sBaseUrl({ K3S_API_URL: 'https://k3s.example:6443/' })).toBe('https://k3s.example:6443');
    expect(isLoopbackOrchestratorUrl('https://localhost:6443')).toBe(true);
    expect(inventoryStatus('active')).toBe('active');
    expect(inventoryStatusLabel('provisioning')).toBe('Pending orchestrator');
    expect(runtimeStatusLabel({ configured: false, reachable: false, loopback: false })).toBe(
      'Orchestrator not attached',
    );
    expect(ORCHESTRATOR_ABSENT.fleet).toBe(false);
    expect(ORCHESTRATOR_ABSENT.detail).toMatch(/Replica counts/i);
    expect(workloadsCopy(false, 0).available).toBe(false);
    expect(workloadsCopy(true, 0).title).toBe('No workloads recorded');
    expect(logsCopy().collected).toBe(false);
    expect(meterCopy().pods).toBeNull();
    expect(meterCopy().observedReplicas).toBeNull();
  });

  it('reads container catalog prices from the plan registry', () => {
    const starter = getPlan('containers-starter');
    expect(starter?.category).toBe('containers');
    expect(catalogPlans().map((plan) => plan.id)).toContain('containers-starter');
    expect(catalogPlans()[0]?.monthlyPaise).toBe(starter?.price_monthly_paise);
    expect(catalogPlans().every((plan) => plan.features.every((feature) => !/kubectl/i.test(feature)))).toBe(true);
  });
});
