import { describe, expect, it } from 'vitest';
import { createDomainEvent } from '@vaulthost/contracts';
import { InProcessEventTransport } from '@/lib/events/inProcessTransport';

describe('InProcessEventTransport', () => {
  it('publishes a DomainEventEnvelope to subscribers', async () => {
    const transport = new InProcessEventTransport();
    const seen: string[] = [];
    transport.subscribe('order.fulfilled', (ev) => {
      seen.push(ev.tenantId);
    });
    await transport.publish(
      createDomainEvent({
        type: 'order.fulfilled',
        tenantId: 'user-1',
        payload: { orderId: 'o1' },
      })
    );
    expect(seen).toEqual(['user-1']);
  });
});
