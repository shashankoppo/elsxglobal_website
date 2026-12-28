import { describe, expect, it } from 'vitest';
import { fromDatetimeLocalValue, parseCommercialCreatedAt, toDatetimeLocalValue } from '@/lib/admin/createdAt';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('commercial created_at corrections', () => {
  it('accepts a past timestamp and rejects future or invalid values', () => {
    const past = parseCommercialCreatedAt('2024-03-12T08:15:00.000Z', Date.parse('2026-12-29T00:00:00.000Z'));
    expect(past).toEqual({ iso: '2024-03-12T08:15:00.000Z' });
    const invalid = parseCommercialCreatedAt('not-a-date');
    expect('error' in invalid ? invalid.error : '').toMatch(/valid/);
    const future = parseCommercialCreatedAt('2099-01-01T00:00:00.000Z', Date.parse('2026-12-29T00:00:00.000Z'));
    expect('error' in future ? future.error : '').toMatch(/future/);
  });

  it('round-trips datetime-local values without rewriting audit timestamps', () => {
    const local = toDatetimeLocalValue('2024-03-12T08:15:30.000Z');
    expect(local).toMatch(/2024-03-12T/);
    expect(fromDatetimeLocalValue(local)).toBeTruthy();
    expect(read('app/api/admin/route.ts')).toMatch(/update-record-created-at/);
    expect(read('app/api/admin/route.ts')).toMatch(/created_at: new Date\(\)\.toISOString\(\)/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/CreatedAtEditor/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/update-record-created-at/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/entity: 'service'/);
    expect(read('app/api/admin/route.ts')).toMatch(/Created-date corrections use update-record-created-at/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/Service activity/);
    expect(read('app/admin/components/orders-tab.tsx')).toMatch(/update-record-created-at/);
    expect(read('app/admin/components/invoices-desk.tsx')).toMatch(/update-record-created-at/);
  });
});
