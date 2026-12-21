import { describe, expect, it } from 'vitest';
import {
  CONTRACTS_VERSION,
  assertDomainEventEnvelope,
  createDomainEvent,
} from '@vaulthost/contracts';

describe('DomainEventEnvelope', () => {
  it('creates a valid envelope', () => {
    const ev = createDomainEvent({
      type: 'order.fulfilled',
      tenantId: 'user-1',
      payload: { orderId: 'o1' },
      correlationId: 'corr-1',
    });
    expect(ev.schemaVersion).toBe(1);
    expect(ev.type).toBe('order.fulfilled');
    expect(assertDomainEventEnvelope(ev).tenantId).toBe('user-1');
  });

  it('bumps contracts version for event export', () => {
    expect(CONTRACTS_VERSION).toBe('0.1.2');
  });
});
