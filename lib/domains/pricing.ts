/**
 * Domain pricing engine. Client-safe and deterministic.
 * Default rates come from the plan registry and DOMAIN_PRICING; staff overrides,
 * cost-plus rules, promotions, and per-account policies are layered on top.
 * All money is integer paise, rounded to whole rupees to match checkout.
 */

import { DOMAIN_PRICING } from '@/lib/data/cloud-pricing';
import { listDomainTlds, type DomainTld } from '@/lib/domains/catalog';

export type DomainOperationKind = 'register' | 'renew' | 'transfer';

export type DomainRateOverride = {
  planId: string;
  enabled: boolean;
  mode: 'fixed' | 'cost_plus';
  registerPaise: number;
  renewPaise: number;
  transferPaise: number;
  costRegisterPaise: number;
  costRenewPaise: number;
  costTransferPaise: number;
  markupBps: number | null;
  promoPaise: number | null;
  promoEndsAt: string | null;
  minYears: number;
  maxYears: number;
  privacySupported: boolean;
  featured: boolean;
  note: string;
};

export type DiscountTier = { min: number; bps: number };

export type DomainPricingPolicy = {
  defaultMarkupBps: number;
  minMarginBps: number;
  maxDiscountBps: number;
  termTiers: DiscountTier[];
  volumeTiers: DiscountTier[];
  defaultMaxDomains: number;
  requirePaidTransfer: boolean;
};

export type DomainAccountPolicy = {
  userId: string;
  label: string;
  discountBps: number;
  maxDomains: number | null;
  purchaseBlocked: boolean;
  transferOutBlocked: boolean;
  note: string;
};

export type DomainRate = DomainTld & {
  enabled: boolean;
  registerPaise: number;
  listRegisterPaise: number;
  renewPaise: number;
  transferPaise: number;
  promoEndsAt: string | null;
  minYears: number;
  maxYears: number;
  privacySupported: boolean;
  note: string;
};

export type DomainPriceBook = {
  rates: DomainRate[];
  termTiers: DiscountTier[];
  volumeTiers: DiscountTier[];
  maxDiscountBps: number;
  account: {
    signedIn: boolean;
    label: string;
    discountBps: number;
    ownedDomains: number;
    maxDomains: number;
    purchaseBlocked: boolean;
  };
};

export type DomainQuote = {
  planId: string;
  tld: string;
  kind: DomainOperationKind;
  years: number;
  lines: Array<{ label: string; paise: number }>;
  listPaise: number;
  discountBps: number;
  discountPaise: number;
  discountReasons: string[];
  totalPaise: number;
  nextRenewalPaise: number;
};

export const DEFAULT_DOMAIN_POLICY: DomainPricingPolicy = {
  defaultMarkupBps: 2500,
  minMarginBps: 500,
  maxDiscountBps: 3000,
  termTiers: [],
  volumeTiers: [],
  defaultMaxDomains: 100,
  requirePaidTransfer: true,
};

const REGISTRY_MIN_YEARS: Record<string, number> = { '.ai': 2 };

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) && value !== null && value !== '' && value !== undefined ? Math.min(max, Math.max(min, n)) : fallback;
};

export const roundRupee = (paise: number) => Math.max(0, Math.round(paise / 100) * 100);

export function defaultRateOverride(tld: DomainTld): DomainRateOverride {
  const row = DOMAIN_PRICING.find((item) => item.tld === tld.tld);
  return {
    planId: tld.planId,
    enabled: true,
    mode: 'fixed',
    registerPaise: tld.pricePaise,
    renewPaise: row ? Math.round(row.renewal * 100) : tld.pricePaise,
    transferPaise: row ? Math.round(row.transfer * 100) : tld.pricePaise,
    costRegisterPaise: 0,
    costRenewPaise: 0,
    costTransferPaise: 0,
    markupBps: null,
    promoPaise: null,
    promoEndsAt: null,
    minYears: REGISTRY_MIN_YEARS[tld.tld] || 1,
    maxYears: 10,
    privacySupported: true,
    featured: tld.popular,
    note: '',
  };
}

function tiers(raw: unknown, max: number): DiscountTier[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({ min: clampInt(item?.min, 2, max, 0), bps: clampInt(item?.bps, 0, 9000, 0) }))
    .filter((item) => item.min >= 2 && item.bps > 0)
    .sort((a, b) => a.min - b.min)
    .slice(0, 6);
}

export function normalizePolicy(raw: Partial<DomainPricingPolicy> | null | undefined): DomainPricingPolicy {
  const d = DEFAULT_DOMAIN_POLICY;
  const r = raw || {};
  return {
    defaultMarkupBps: clampInt(r.defaultMarkupBps, 0, 50000, d.defaultMarkupBps),
    minMarginBps: clampInt(r.minMarginBps, 0, 20000, d.minMarginBps),
    maxDiscountBps: clampInt(r.maxDiscountBps, 0, 9000, d.maxDiscountBps),
    termTiers: tiers(r.termTiers, 10),
    volumeTiers: tiers(r.volumeTiers, 10000),
    defaultMaxDomains: clampInt(r.defaultMaxDomains, 1, 100000, d.defaultMaxDomains),
    requirePaidTransfer: r.requirePaidTransfer === undefined ? d.requirePaidTransfer : r.requirePaidTransfer === true,
  };
}

export function normalizeRateOverride(tld: DomainTld, raw: Partial<DomainRateOverride> | null | undefined): DomainRateOverride {
  const d = defaultRateOverride(tld);
  if (!raw) return d;
  const money = (v: unknown, f: number) => roundRupee(clampInt(v, 0, 100_000_000, f));
  const price = (v: unknown, f: number) => Math.max(100, money(v, f));
  const minYears = clampInt(raw.minYears, 1, 10, d.minYears);
  const promoEnd = raw.promoEndsAt && !Number.isNaN(Date.parse(raw.promoEndsAt)) ? new Date(raw.promoEndsAt).toISOString() : null;
  const promo = raw.promoPaise ? price(raw.promoPaise, 0) : null;
  return {
    planId: tld.planId,
    enabled: raw.enabled === undefined ? d.enabled : raw.enabled === true,
    mode: raw.mode === 'cost_plus' ? 'cost_plus' : 'fixed',
    registerPaise: price(raw.registerPaise, d.registerPaise),
    renewPaise: price(raw.renewPaise, d.renewPaise),
    transferPaise: price(raw.transferPaise, d.transferPaise),
    costRegisterPaise: money(raw.costRegisterPaise, 0),
    costRenewPaise: money(raw.costRenewPaise, 0),
    costTransferPaise: money(raw.costTransferPaise, 0),
    markupBps: raw.markupBps == null ? null : clampInt(raw.markupBps, 0, 50000, 0),
    promoPaise: promo && promoEnd ? promo : null,
    promoEndsAt: promo && promoEnd ? promoEnd : null,
    minYears,
    maxYears: clampInt(raw.maxYears, minYears, 10, d.maxYears),
    privacySupported: raw.privacySupported === undefined ? d.privacySupported : raw.privacySupported === true,
    featured: raw.featured === undefined ? d.featured : raw.featured === true,
    note: String(raw.note || '').trim().slice(0, 160),
  };
}

export function normalizeAccountPolicy(userId: string, raw: Partial<DomainAccountPolicy> | null | undefined): DomainAccountPolicy {
  const r = raw || {};
  return {
    userId,
    label: String(r.label || '').trim().slice(0, 40),
    discountBps: clampInt(r.discountBps, 0, 9000, 0),
    maxDomains: r.maxDomains == null || (r.maxDomains as unknown) === '' ? null : clampInt(r.maxDomains, 0, 100000, 0),
    purchaseBlocked: r.purchaseBlocked === true,
    transferOutBlocked: r.transferOutBlocked === true,
    note: String(r.note || '').trim().slice(0, 300),
  };
}

export function costPlus(costPaise: number, markupBps: number): number {
  return Math.ceil((costPaise * (10000 + markupBps)) / 1_000_000) * 100;
}

export function marginFloor(costPaise: number, policy: DomainPricingPolicy): number {
  return costPaise > 0 ? costPlus(costPaise, policy.minMarginBps) : 0;
}

export function resolveRate(tld: DomainTld, override: DomainRateOverride, policy: DomainPricingPolicy, now = Date.now()): DomainRate {
  const markup = Math.max(override.markupBps ?? policy.defaultMarkupBps, policy.minMarginBps);
  const pick = (fixed: number, cost: number) => {
    if (override.mode === 'cost_plus' && cost > 0) return costPlus(cost, markup);
    return Math.max(fixed, marginFloor(cost, policy));
  };
  const list = pick(override.registerPaise, override.costRegisterPaise);
  const promoLive = Boolean(override.promoPaise && override.promoEndsAt && Date.parse(override.promoEndsAt) > now);
  const register = promoLive
    ? Math.min(list, Math.max(override.promoPaise!, marginFloor(override.costRegisterPaise, policy)))
    : list;
  return {
    ...tld,
    popular: override.featured,
    pricePaise: register,
    enabled: override.enabled,
    registerPaise: register,
    listRegisterPaise: list,
    renewPaise: pick(override.renewPaise, override.costRenewPaise),
    transferPaise: pick(override.transferPaise, override.costTransferPaise),
    promoEndsAt: register < list ? override.promoEndsAt : null,
    minYears: override.minYears,
    maxYears: override.maxYears,
    privacySupported: override.privacySupported,
    note: override.note,
  };
}

export function buildPriceBook(input: {
  overrides?: DomainRateOverride[];
  policy?: DomainPricingPolicy;
  account?: DomainAccountPolicy | null;
  ownedDomains?: number;
  signedIn?: boolean;
  now?: number;
} = {}): DomainPriceBook {
  const policy = input.policy || DEFAULT_DOMAIN_POLICY;
  const byId = new Map((input.overrides || []).map((row) => [row.planId, row]));
  return {
    rates: listDomainTlds().map((tld) => resolveRate(tld, byId.get(tld.planId) || defaultRateOverride(tld), policy, input.now)),
    termTiers: policy.termTiers,
    volumeTiers: policy.volumeTiers,
    maxDiscountBps: policy.maxDiscountBps,
    account: {
      signedIn: Boolean(input.signedIn),
      label: input.account?.label || '',
      discountBps: input.account?.discountBps || 0,
      ownedDomains: input.ownedDomains || 0,
      maxDomains: input.account?.maxDomains ?? policy.defaultMaxDomains,
      purchaseBlocked: Boolean(input.account?.purchaseBlocked),
    },
  };
}

export function tierFor(list: DiscountTier[], value: number): DiscountTier | undefined {
  return [...list].reverse().find((tier) => value >= tier.min);
}

export function termRange(rate: Pick<DomainRate, 'minYears' | 'maxYears'>, kind: DomainOperationKind, remainingYears = 0) {
  if (kind === 'transfer') return { min: 1, max: 1 };
  if (kind === 'renew') {
    const max = Math.max(0, Math.min(rate.maxYears, 10 - Math.ceil(remainingYears)));
    return { min: Math.min(rate.minYears, max), max };
  }
  return { min: rate.minYears, max: rate.maxYears };
}

export function clampTerm(rate: Pick<DomainRate, 'minYears' | 'maxYears'>, kind: DomainOperationKind, years: number, remainingYears = 0) {
  const { min, max } = termRange(rate, kind, remainingYears);
  return Math.min(max, Math.max(min, Math.trunc(years) || min));
}

const pct = (bps: number) => `${Number((bps / 100).toFixed(2))}%`;

export function quoteDomain(
  book: DomainPriceBook,
  planId: string,
  kind: DomainOperationKind,
  requestedYears: number,
  options: { remainingYears?: number; floorPaise?: number } = {},
): DomainQuote | null {
  const rate = book.rates.find((row) => row.planId === planId);
  if (!rate) return null;
  const years = clampTerm(rate, kind, requestedYears, options.remainingYears || 0);
  if (years < 1) return null;

  const lines: DomainQuote['lines'] = [];
  if (kind === 'register') {
    lines.push({ label: `First year registration`, paise: rate.registerPaise });
    if (years > 1) lines.push({ label: `${years - 1} additional ${years === 2 ? 'year' : 'years'} at renewal rate`, paise: rate.renewPaise * (years - 1) });
  } else if (kind === 'renew') {
    lines.push({ label: `Renewal for ${years} ${years === 1 ? 'year' : 'years'}`, paise: rate.renewPaise * years });
  } else {
    lines.push({ label: 'Transfer including one year', paise: rate.transferPaise });
  }
  const listPaise = lines.reduce((sum, line) => sum + line.paise, 0);

  const reasons: string[] = [];
  let bps = 0;
  const term = kind === 'transfer' ? undefined : tierFor(book.termTiers, years);
  if (term) {
    bps += term.bps;
    reasons.push(`${term.min}+ year term (${pct(term.bps)})`);
  }
  const volume = tierFor(book.volumeTiers, book.account.ownedDomains);
  if (volume) {
    bps += volume.bps;
    reasons.push(`${volume.min}+ domain portfolio (${pct(volume.bps)})`);
  }
  if (book.account.discountBps > 0) {
    bps += book.account.discountBps;
    reasons.push(`${book.account.label || 'Account'} pricing (${pct(book.account.discountBps)})`);
  }
  const discountBps = Math.min(bps, book.maxDiscountBps);
  const discounted = roundRupee((listPaise * (10000 - discountBps)) / 10000);
  const totalPaise = Math.min(listPaise, Math.max(100, discounted, options.floorPaise || 0));
  const recurring = Math.min((volume?.bps || 0) + book.account.discountBps, book.maxDiscountBps);

  return {
    planId,
    tld: rate.tld,
    kind,
    years,
    lines,
    listPaise,
    discountBps,
    discountPaise: listPaise - totalPaise,
    discountReasons: reasons,
    totalPaise,
    nextRenewalPaise: roundRupee((rate.renewPaise * (10000 - recurring)) / 10000),
  };
}

export function quoteFloor(override: DomainRateOverride, policy: DomainPricingPolicy, kind: DomainOperationKind, years: number): number {
  if (kind === 'transfer') return marginFloor(override.costTransferPaise, policy);
  if (kind === 'renew') return marginFloor(override.costRenewPaise * years, policy);
  return marginFloor(override.costRegisterPaise + override.costRenewPaise * Math.max(0, years - 1), policy);
}

export function purchaseBlockReason(book: DomainPriceBook, rate: DomainRate, kind: DomainOperationKind): string | null {
  if (book.account.purchaseBlocked) return 'Domain purchases are paused on this account. Contact support.';
  if (kind === 'renew') return null;
  if (!rate.enabled) return `${rate.tld} domains are not available for purchase right now.`;
  if (book.account.ownedDomains >= book.account.maxDomains) {
    return `This account has reached its limit of ${book.account.maxDomains} domains. Contact support to raise it.`;
  }
  return null;
}

/** Multi-year ownership cost used by the pricing calculator. */
export function ownershipCost(rate: DomainRate, years: number): number {
  const n = Math.max(1, Math.trunc(years));
  return rate.registerPaise + rate.renewPaise * (n - 1);
}
