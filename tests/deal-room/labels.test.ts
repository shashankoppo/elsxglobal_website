import { describe, expect, it } from 'vitest';
import { dealRoomKindLabel, dealRoomStatusLabel, DEAL_ROOM_KINDS } from '@/lib/deal-room/labels';

describe('deal room labels', () => {
  it('uses customer-facing names instead of raw kind ids', () => {
    expect(dealRoomKindLabel('sales_quote')).toBe('Sales quote');
    expect(dealRoomStatusLabel('negotiating')).toBe('In discussion');
    expect(DEAL_ROOM_KINDS.some((kind) => kind.id === 'investor')).toBe(true);
  });
});
