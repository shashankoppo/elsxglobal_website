import { describe, expect, it } from 'vitest';
import { fromDatetimeLocalValue, parseCommercialCreatedAt, toDatetimeLocalValue } from '@/lib/admin/createdAt';
import { addRenewalTerm, domainYearsFromTermMonths } from '@/lib/admin/renewalTerm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('commercial issued_at corrections', () => {
  it('accepts a past timestamp and rejects future or invalid values', () => {
    const past = parseCommercialCreatedAt('2024-03-12T08:15:00.000Z', Date.parse('2026-12-29T00:00:00.000Z'));
    expect(past).toEqual({ iso: '2024-03-12T08:15:00.000Z' });
    const invalid = parseCommercialCreatedAt('not-a-date');
    expect('error' in invalid ? invalid.error : '').toMatch(/valid/);
    const future = parseCommercialCreatedAt('2099-01-01T00:00:00.000Z', Date.parse('2026-12-29T00:00:00.000Z'));
    expect('error' in future ? future.error : '').toMatch(/future/);
  });

  it('keeps created_at immutable and saves issued dates instead', () => {
    const local = toDatetimeLocalValue('2024-03-12T08:15:30.000Z');
    expect(local).toMatch(/2024-03-12T/);
    expect(fromDatetimeLocalValue(local)).toBeTruthy();
    expect(read('app/api/admin/route.ts')).toMatch(/update-record-created-at/);
    expect(read('app/api/admin/route.ts')).toMatch(/Save the issued date instead/);
    expect(read('app/api/admin/route.ts')).toMatch(/update-record-issued-at/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/IssuedAtEditor/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/update-record-issued-at/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/entity: 'service'/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/RenewalTermControls/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/Service activity/);
    expect(read('app/admin/components/orders-tab.tsx')).toMatch(/update-record-issued-at/);
    expect(read('app/admin/components/invoices-desk.tsx')).toMatch(/update-record-issued-at/);
    expect(read('supabase/migrations/20261229170000_issued_at.sql')).toMatch(/issued_at/);
  });

  it('extends renewal by years and months from the current date', () => {
    const next = addRenewalTerm('2026-01-27T00:00:00.000Z', { years: 2 });
    expect(new Date(next).getFullYear()).toBe(2028);
    expect(domainYearsFromTermMonths(24)).toBe(2);
    expect(domainYearsFromTermMonths(12)).toBe(1);
  });
});
