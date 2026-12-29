import { describe, expect, it } from 'vitest';
import { calculateCheckoutTotals } from '@/lib/billing/pricingMath';
import { listDomainTlds } from '@/lib/domains/catalog';
import { analyzePortfolio, DEFAULT_DOMAIN_PREFERENCES, normalizePreferences, normalizeTags } from '@/lib/domains/portfolio';
import {
  buildPriceBook, defaultRateOverride, normalizeAccountPolicy, normalizePolicy, normalizeRateOverride,
  purchaseBlockReason, quoteDomain, quoteFloor, resolveRate, termRange,
} from '@/lib/domains/pricing';

const com = listDomainTlds().find((row) => row.tld === '.com')!;
const policy = normalizePolicy(null);

describe('domain pricing engine', () => {
  it('charges the registration price first and renewal price after', () => {
    const book = buildPriceBook();
    const rate = book.rates.find((row) => row.planId === com.planId)!;
    expect(quoteDomain(book, com.planId, 'register', 1)!.totalPaise).toBe(rate.registerPaise);
    expect(quoteDomain(book, com.planId, 'register', 3)!.totalPaise).toBe(rate.registerPaise + rate.renewPaise * 2);
    expect(quoteDomain(book, com.planId, 'renew', 2)!.totalPaise).toBe(rate.renewPaise * 2);
    expect(quoteDomain(book, com.planId, 'transfer', 5)!.totalPaise).toBe(rate.transferPaise);
  });

  it('applies cost-plus markup and a margin floor', () => {
    const base = defaultRateOverride(com);
    const plus = resolveRate(com, { ...base, mode: 'cost_plus', costRegisterPaise: 100000, markupBps: 2000 }, policy);
    expect(plus.registerPaise).toBe(120000);
    const low = resolveRate(com, { ...base, registerPaise: 50000, costRegisterPaise: 100000 }, policy);
    expect(low.registerPaise).toBe(105000);
  });

  it('only uses a promotion before it ends', () => {
    const rate = normalizeRateOverride(com, { promoPaise: 50000, promoEndsAt: '2030-01-01T00:00:00Z' });
    expect(resolveRate(com, rate, policy, Date.parse('2029-01-01')).registerPaise).toBe(50000);
    expect(resolveRate(com, rate, policy, Date.parse('2031-01-01')).registerPaise).toBe(com.pricePaise);
  });

  it('caps combined discounts and respects the floor', () => {
    const rules = normalizePolicy({ termTiers: [{ min: 2, bps: 2000 }], volumeTiers: [{ min: 5, bps: 2000 }], maxDiscountBps: 3000 });
    const book = buildPriceBook({ policy: rules, ownedDomains: 6, signedIn: true, account: normalizeAccountPolicy('u', { discountBps: 1000 }) });
    const quote = quoteDomain(book, com.planId, 'renew', 2)!;
    expect(quote.discountBps).toBe(3000);
    expect(quote.totalPaise % 100).toBe(0);
    const override = { ...defaultRateOverride(com), costRenewPaise: 90000 };
    const floor = quoteFloor(override, rules, 'renew', 2);
    expect(quoteDomain(book, com.planId, 'renew', 2, { floorPaise: floor })!.totalPaise).toBe(floor);
  });

  it('enforces term limits and account limits', () => {
    const ai = buildPriceBook().rates.find((row) => row.tld === '.ai')!;
    expect(termRange(ai, 'register').min).toBe(2);
    expect(termRange({ minYears: 1, maxYears: 10 }, 'renew', 9.5).max).toBe(0);
    const book = buildPriceBook({ ownedDomains: 2, signedIn: true, account: normalizeAccountPolicy('u', { maxDomains: 2 }) });
    const rate = book.rates[0];
    expect(purchaseBlockReason(book, rate, 'register')).toMatch(/limit/);
    expect(purchaseBlockReason(book, rate, 'renew')).toBeNull();
  });

  it('feeds the quoted domain total into checkout', () => {
    const math = calculateCheckoutTotals({ baseMonthly: 899, billingCycle: 'annual', planTier: 'domain', termYears: 2, domainTermAmount: 1898, includeGst: false });
    expect(math.baseTermAmount).toBe(1898);
    expect(math.payableTotal).toBe(1898);
  });
});

describe('domain portfolio', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const healthy = {
    id: 'a', domain: 'a.com', lifecycle: 'active' as const, expires: '2027-06-01', locked: true, privacy: true,
    privacySupported: true, nameservers: ['ns1.x.com', 'ns2.x.com'], checkedAt: '2026-11-30', autoRenew: true, renewalPaise: 99900,
  };

  it('scores a healthy portfolio and forecasts renewals', () => {
    const report = analyzePortfolio([healthy], DEFAULT_DOMAIN_PREFERENCES, now);
    expect(report.score).toBe(100);
    expect(report.actions).toHaveLength(0);
    expect(report.forecast.find((m) => m.month === '2027-06')?.paise).toBe(99900);
  });

  it('prioritizes urgent renewals over security fixes', () => {
    const report = analyzePortfolio([{ ...healthy, expires: '2026-12-05', locked: false, lifecycle: 'expiring_soon' }], DEFAULT_DOMAIN_PREFERENCES, now);
    expect(report.actions.map((a) => a.kind)).toEqual(['renew', 'lock']);
    expect(report.dueNext90Paise).toBe(99900);
  });

  it('normalizes preferences and tags', () => {
    expect(normalizePreferences({ nameservers: ['ns1.x.com'] }).nameservers).toEqual([]);
    expect(normalizeTags('Prod, prod, <b>x')).toEqual(['prod', 'bx']);
  });
});
