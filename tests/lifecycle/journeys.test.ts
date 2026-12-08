import { describe, expect, it } from 'vitest';
import { JOURNEYS, positionsFromFacts, stageOf, type LifecycleFacts } from '@/lib/lifecycle/journeys';

function facts(partial: Partial<LifecycleFacts> = {}): LifecycleFacts {
  return {
    purchasesOpen: true,
    hasPriorPurchase: false,
    latestOrderStatus: null,
    serviceStatuses: [],
    openTickets: 0,
    inProgressTickets: 0,
    resellerStatus: null,
    partnerStatus: null,
    staffRole: null,
    events: [],
    ...partial,
  };
}

describe('account lifecycle', () => {
  it('defines a stage record for every persona track', () => {
    expect(JOURNEYS.map((j) => j.id)).toEqual(['customer', 'reseller', 'partner', 'support', 'staff', 'offboard']);
    for (const journey of JOURNEYS) {
      expect(journey.stages.length).toBeGreaterThan(1);
      for (const stage of journey.stages) {
        expect(stage.happens.length).toBeGreaterThan(10);
        expect(stage.automatic).toBe(false);
      }
    }
  });

  it('pauses a first purchase without treating a paying customer as new', () => {
    const paused = positionsFromFacts(facts({ purchasesOpen: false }));
    expect(paused.find((p) => p.journeyId === 'customer')?.stageId).toBe('purchases_paused');
    const returning = positionsFromFacts(facts({
      purchasesOpen: false,
      hasPriorPurchase: true,
      latestOrderStatus: 'active',
      serviceStatuses: ['active'],
    }));
    expect(returning.find((p) => p.journeyId === 'customer')?.stageId).toBe('service_live');
  });

  it('keeps offboarding as a request until staff closes it', () => {
    const requested = positionsFromFacts(facts({
      serviceStatuses: ['active'],
      events: [{ journey: 'offboard', stage: 'offboard_requested' }],
    }));
    expect(requested.find((p) => p.journeyId === 'customer')?.stageId).toBe('service_live');
    expect(requested.find((p) => p.journeyId === 'offboard')?.stageId).toBe('requested');
    expect(stageOf('offboard', 'requested')?.automatic).toBe(false);
  });

  it('places reseller, partner, support, and staff independently', () => {
    const rows = positionsFromFacts(facts({
      resellerStatus: 'active',
      partnerStatus: 'review',
      openTickets: 2,
      staffRole: 'support_admin',
    }));
    expect(rows.find((p) => p.journeyId === 'reseller')?.stageId).toBe('authorized');
    expect(rows.find((p) => p.journeyId === 'partner')?.stageId).toBe('pending');
    expect(rows.find((p) => p.journeyId === 'support')?.stageId).toBe('open');
    expect(rows.find((p) => p.journeyId === 'staff')?.stageId).toBe('scoped');
  });
});
