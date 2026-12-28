import { describe, expect, it } from 'vitest';
import { publishBusEvent } from '@/lib/bus/eventBus';

describe('platform event bus', () => {
  it('persists a typed event without throwing when the insert succeeds', async () => {
    const inserts: unknown[] = [];
    const admin = {
      from(table: string) {
        return {
          insert: async (row: unknown) => {
            if (table === 'platform_bus_events') inserts.push(row);
            return { error: null };
          },
          select: () => ({
            limit: async () => ({ data: [{ id: 'seed' }] }),
            eq: () => ({
              eq: async () => ({ data: [] }),
            }),
          }),
        };
      },
    };
    await publishBusEvent(admin as never, {
      channel: 'sale.quote',
      eventType: 'quote.sent',
      modelId: 'sale.quote',
      recordId: 'q1',
      payload: { quoteNumber: 'Q-1' },
    });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ channel: 'sale.quote', event_type: 'quote.sent', model_id: 'sale.quote' });
  });
});
