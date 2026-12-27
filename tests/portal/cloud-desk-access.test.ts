import { describe, expect, it } from 'vitest';
import { safeOwnerIds } from '@/lib/portal/cloudDeskAccess';

describe('cloud desk owner ids', () => {
  it('keeps only UUIDs and drops duplicates', () => {
    const owner = '11111111-1111-4111-8111-111111111111';
    expect(safeOwnerIds([owner, owner, 'not-a-uuid', ''])).toEqual([owner]);
  });
});
