import { describe, it, expect, vi } from 'vitest';
import {
  applyOrchestrationEvent,
  canTransition,
  mapDbStatusToOrchestration,
  LIFECYCLE_CONTRACT,
} from '@/lib/orchestration/lifecycle';
import {
  buildUsageRecordRow,
  computeAmountPaise,
  recordUsage,
  recordWorkerInvocations,
} from '@/lib/orchestration/usageMeter';
import {
  COMPETITIVE_SERVICE_MATRIX,
  summarizeMatrix,
} from '@/lib/orchestration/competitive-matrix';
import {
  getOrchestrationPlaneSummary,
  resolveFulfillmentMode,
} from '@/lib/orchestration';

describe('Orchestration lifecycle state machine', () => {
  it('walks happy path catalog → active', () => {
    let state = applyOrchestrationEvent('catalog_selected', 'CREATE_ORDER');
    expect(state.ok && state.state).toBe('order_created');
    state = applyOrchestrationEvent('order_created', 'AWAIT_PAYMENT');
    expect(state.ok && state.state).toBe('payment_pending');
    state = applyOrchestrationEvent('payment_pending', 'PAYMENT_OK');
    expect(state.ok && state.state).toBe('payment_captured');
    state = applyOrchestrationEvent('payment_captured', 'CLAIM_OK');
    expect(state.ok && state.state).toBe('claim_won');
    state = applyOrchestrationEvent('claim_won', 'FULFILL_START');
    expect(state.ok && state.state).toBe('fulfilling');
    state = applyOrchestrationEvent('fulfilling', 'PROVISION_MANUAL');
    expect(state.ok && state.state).toBe('provisioning_manual');
    state = applyOrchestrationEvent('provisioning_manual', 'CREDENTIALS_QUEUED');
    expect(state.ok && state.state).toBe('credentials_pending');
    state = applyOrchestrationEvent('credentials_pending', 'ACTIVATE');
    expect(state.ok && state.state).toBe('active');
  });

  it('models claim race loser as idempotent', () => {
    expect(canTransition('payment_captured', 'CLAIM_MISS')).toBe(true);
    const lost = applyOrchestrationEvent('payment_captured', 'CLAIM_MISS');
    expect(lost.ok && lost.state).toBe('claim_lost_idempotent');
  });

  it('rejects invalid transitions', () => {
    const bad = applyOrchestrationEvent('payment_pending', 'ACTIVATE');
    expect(bad.ok).toBe(false);
  });

  it('maps DB order/service statuses', () => {
    expect(mapDbStatusToOrchestration('pending_payment')).toBe('payment_pending');
    expect(mapDbStatusToOrchestration('provisioning')).toBe('fulfilling');
    expect(mapDbStatusToOrchestration('active', 'active')).toBe('active');
    expect(mapDbStatusToOrchestration('paid', 'suspended')).toBe('suspended');
  });

  it('exposes atomic claim contract', () => {
    expect(LIFECYCLE_CONTRACT.claimRpc).toBe('claim_order_for_fulfillment');
    expect(LIFECYCLE_CONTRACT.modes).toContain('manual');
    expect(LIFECYCLE_CONTRACT.meterTable).toBe('usage_records');
  });
});

describe('A-03 usage meter writers', () => {
  it('computes paise amounts without floats', () => {
    expect(computeAmountPaise(10, 50)).toBe(500);
    expect(() => computeAmountPaise(-1, 10)).toThrow();
    expect(() => computeAmountPaise(1, 1.5 as never)).toThrow();
  });

  it('builds usage_records row shape', () => {
    const row = buildUsageRecordRow({
      userId: '11111111-1111-1111-1111-111111111111',
      productType: 'workers',
      quantity: 42,
      unit: 'requests',
      unitPricePaise: 1,
    });
    expect(row.amount_paise).toBe(42);
    expect(row.product_type).toBe('workers');
    expect(row.invoiced).toBe(false);
  });

  it('skips zero-quantity ticks', async () => {
    const insert = vi.fn();
    const supabase = {
      from: () => ({
        insert: (...args: unknown[]) => {
          insert(...args);
          return {
            select: () => ({
              single: async () => ({ data: null, error: null }),
            }),
          };
        },
      }),
    };
    const result = await recordUsage(supabase as never, {
      userId: 'u1',
      productType: 'workers',
      quantity: 0,
      unit: 'requests',
      unitPricePaise: 1,
    });
    expect(result.success).toBe(true);
    expect(result.skipped).toBe(true);
    expect(insert).not.toHaveBeenCalled();
  });

  it('writes worker invocation via service client', async () => {
    const supabase = {
      from: () => ({
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: { id: 'rec_1' },
              error: null,
            }),
          }),
        }),
      }),
    };
    const result = await recordWorkerInvocations(supabase as never, {
      userId: 'u1',
      requestCount: 5,
    });
    expect(result.success).toBe(true);
    expect(result.record?.amount_paise).toBe(5);
  });
});

describe('Competitive matrix honesty', () => {
  it('does not claim every family as have', () => {
    const summary = summarizeMatrix();
    expect(summary.have).toBeGreaterThan(0);
    expect(summary.building + summary.planned + summary.later).toBeGreaterThan(0);
    expect(COMPETITIVE_SERVICE_MATRIX.length).toBeGreaterThanOrEqual(15);
  });

  it('defaults fulfillment mode to manual', () => {
    expect(resolveFulfillmentMode()).toBe('manual');
    const plane = getOrchestrationPlaneSummary();
    expect(plane.honesty).toMatch(/not AWS\/GCP\/Cloudflare/i);
  });
});
