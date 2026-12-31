import { describe, expect, it } from 'vitest';
import { buildStatusPayload, fulfillmentComponent } from '@/lib/health/status';
import type { HealthSnapshot } from '@/lib/health/snapshot';
import { isBetaPurchasablePlan, validatePlanForOrder } from '@/lib/platform/plan-registry';

const healthy: HealthSnapshot = {
  status: 'healthy',
  timestamp: '2026-12-23T00:00:00.000Z',
  uptime: 10,
  version: '0.1.0',
  auth: { status: 'connected' },
  database: {
    configured: true,
    hasServiceRoleKey: true,
    hasDirectDbUrl: true,
    directPostgres: 'connected',
    healAttempted: false,
    status: 'connected',
    latencyMs: 12,
  },
  schema: { ready: true, missingCount: 0, claimFunction: true, healed: false },
  vaultModule: null,
};

describe('public status payload', () => {
  it('stays operational when health, schema, and OpenAPI are live', () => {
    const payload = buildStatusPayload(healthy, 200, true);
    expect(payload.overall).toBe('operational');
    expect(payload.slaTarget).toBe('99.9%');
    expect(payload.components.find((c) => c.id === 'schema')?.status).toBe('operational');
    expect(payload.notes.join(' ')).not.toMatch(/99\.99%/);
    expect(payload.components.find((c) => c.id === 'app-health')?.group).toBe('control-plane');
    expect(payload.notes.join(' ')).toMatch(/live in-process probes/);
  });

  it('marks commerce degraded when the claim function is missing', () => {
    const payload = buildStatusPayload(
      { ...healthy, schema: { ...healthy.schema, claimFunction: false } },
      200,
      true
    );
    expect(payload.components.find((c) => c.id === 'schema')?.status).toBe('degraded');
    expect(payload.overall).toBe('degraded');
  });

  it('reports staff fulfillment as the live default', () => {
    const prev = process.env.FULFILLMENT_MODE;
    delete process.env.FULFILLMENT_MODE;
    try {
      const row = fulfillmentComponent();
      expect(row.status).toBe('operational');
      expect(row.detail).toMatch(/manual staff/);
      const blocked = fulfillmentComponent({
        ...healthy,
        schema: { ...healthy.schema, claimFunction: false },
      });
      expect(blocked.status).toBe('degraded');
      expect(blocked.detail).toMatch(/order claim/);
    } finally {
      if (prev === undefined) delete process.env.FULFILLMENT_MODE;
      else process.env.FULFILLMENT_MODE = prev;
    }
  });
});

describe('beta SKU purchase gate', () => {
  it('keeps CDN/WAF/AI purchasable after acknowledgement, not as GA', () => {
    expect(isBetaPurchasablePlan('cdn-starter')).toBe(true);
    expect(isBetaPurchasablePlan('waf-starter')).toBe(true);
    expect(isBetaPurchasablePlan('ai-gateway-starter')).toBe(true);
    expect(isBetaPurchasablePlan('vps-standard')).toBe(false);
    expect(validatePlanForOrder('cdn-starter', 'monthly').valid).toBe(true);
  });
});
