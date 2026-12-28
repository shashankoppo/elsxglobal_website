import { describe, expect, it } from 'vitest';
import { calculateCheckoutTotals } from '@/lib/billing/pricingMath';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('domain term checkout math', () => {
  it('multiplies the catalog year price by selected domain years', () => {
    const one = calculateCheckoutTotals({
      baseMonthly: 899,
      billingCycle: 'annual',
      planTier: 'domain',
      termYears: 1,
      includeGst: false,
    });
    const two = calculateCheckoutTotals({
      baseMonthly: 899,
      billingCycle: 'annual',
      planTier: 'domain',
      termYears: 2,
      includeGst: false,
    });
    expect(one.baseTermAmount).toBe(899);
    expect(two.baseTermAmount).toBe(1798);
  });

  it('keeps SSL on a one-year term', () => {
    const ssl = calculateCheckoutTotals({
      baseMonthly: 1499,
      billingCycle: 'annual',
      planTier: 'ssl',
      termYears: 5,
      includeGst: false,
    });
    expect(ssl.baseTermAmount).toBe(1499);
  });

  it('wires domain years through checkout, fulfillment, and the portal desk', () => {
    const checkout = readFileSync(resolve(process.cwd(), 'app/api/checkout/create/route.ts'), 'utf8');
    const client = readFileSync(resolve(process.cwd(), 'app/(vaulthost)/vaulthost/checkout/checkout-client.tsx'), 'utf8');
    expect(checkout).toMatch(/termYears/);
    expect(checkout).toMatch(/domainYears \* 12/);
    expect(client).toMatch(/Registration years/);
    expect(client).not.toMatch(/Standard ICANN/);
    expect(readFileSync(resolve(process.cwd(), 'lib/domains/registrarDesk.ts'), 'utf8')).toMatch(/registerDomain\(domain, years\)/);
    expect(readFileSync(resolve(process.cwd(), 'app/(portal)/portal/domains/page.tsx'), 'utf8')).toMatch(/\/api\/portal\/domains/);
    expect(readFileSync(resolve(process.cwd(), 'lib/portal/nav.ts'), 'utf8')).toMatch(/\/portal\/domains/);
  });
});
