import { describe, expect, it } from 'vitest';
import { addBillingPeriod, readRenewalServiceId } from '@/lib/billing/subscriptionLifecycle';

describe('subscription period', () => {
  it('adds one month for a monthly term', () => {
    const next = addBillingPeriod(new Date('2026-01-15T00:00:00.000Z'), 'monthly', 1);
    expect(next.toISOString().slice(0, 10)).toBe('2026-02-15');
  });

  it('adds a year for annual billing', () => {
    const next = addBillingPeriod(new Date('2026-03-01T00:00:00.000Z'), 'annual');
    expect(next.toISOString().slice(0, 10)).toBe('2027-03-01');
  });

  it('adds two years when an annual term is 24 months', () => {
    const next = addBillingPeriod(new Date('2026-03-01T00:00:00.000Z'), 'annual', 24);
    expect(next.toISOString().slice(0, 10)).toBe('2028-03-01');
  });

  it('reads a renewal server id from checkout notes when the column is empty', () => {
    const id = '105e951f-3cc6-4cd1-b1db-bba909019609';
    expect(readRenewalServiceId({ notes: JSON.stringify({ renewal_service_id: id }) })).toBe(id);
    expect(readRenewalServiceId({ renewal_service_id: id, notes: '{}' })).toBe(id);
    expect(readRenewalServiceId({ notes: 'manual note' })).toBe('');
  });
});
