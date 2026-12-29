/** Staff-only cost, selling price, and margin math for domains. Money is integer paise. */
import type { DomainTld } from '@/lib/domains/catalog';
import {
  marginFloor, resolveRate,
  type DomainOperationKind, type DomainPricingPolicy, type DomainRate, type DomainRateOverride,
} from '@/lib/domains/pricing';

export type PriceLine = {
  kind: DomainOperationKind;
  cost: number;
  configured: number;
  floor: number;
  sell: number;
  profit: number;
  /** Share of the selling price kept, in basis points. */
  marginBps: number | null;
  /** Uplift over cost, in basis points. */
  markupBps: number | null;
  floored: boolean;
};

export function priceLine(kind: DomainOperationKind, cost: number, sell: number, configured = sell, floor = 0): PriceLine {
  const known = cost > 0;
  return {
    kind, cost, configured, floor, sell,
    profit: known ? sell - cost : 0,
    marginBps: known && sell > 0 ? Math.round(((sell - cost) / sell) * 10000) : null,
    markupBps: known ? Math.round(((sell - cost) / cost) * 10000) : null,
    floored: floor > 0 && sell === floor && configured < floor,
  };
}

export type ExtensionEconomics = {
  planId: string;
  tld: string;
  rate: DomainRate;
  row: DomainRateOverride;
  register: PriceLine;
  renew: PriceLine;
  transfer: PriceLine;
  renewalJumpBps: number;
};

export function extensionEconomics(tld: DomainTld, row: DomainRateOverride, policy: DomainPricingPolicy, now = Date.now()): ExtensionEconomics {
  const rate = resolveRate(tld, row, policy, now);
  const line = (kind: DomainOperationKind, cost: number, sell: number, fixed: number) =>
    priceLine(kind, cost, sell, row.mode === 'cost_plus' && cost > 0 ? sell : fixed, marginFloor(cost, policy));
  return {
    planId: tld.planId,
    tld: tld.tld,
    rate,
    row,
    register: line('register', row.costRegisterPaise, rate.registerPaise, rate.promoEndsAt ? row.promoPaise || row.registerPaise : row.registerPaise),
    renew: line('renew', row.costRenewPaise, rate.renewPaise, row.renewPaise),
    transfer: line('transfer', row.costTransferPaise, rate.transferPaise, row.transferPaise),
    renewalJumpBps: rate.registerPaise > 0 ? Math.round(((rate.renewPaise - rate.registerPaise) / rate.registerPaise) * 10000) : 0,
  };
}

/** Registrar cost for a purchase of the given term. Returns 0 when any needed cost is unknown. */
export function termCost(row: Pick<DomainRateOverride, 'costRegisterPaise' | 'costRenewPaise' | 'costTransferPaise'>, kind: DomainOperationKind, years: number): number {
  const n = Math.max(1, Math.trunc(years) || 1);
  if (kind === 'transfer') return row.costTransferPaise;
  if (kind === 'renew') return row.costRenewPaise * n;
  if (!row.costRegisterPaise || (n > 1 && !row.costRenewPaise)) return 0;
  return row.costRegisterPaise + row.costRenewPaise * (n - 1);
}

/** Selling price that keeps the target share of revenue. */
export function priceForMargin(cost: number, marginBps: number): number {
  const m = Math.min(9000, Math.max(0, marginBps));
  return cost > 0 ? Math.ceil(((cost * 10000) / (10000 - m)) / 100) * 100 : 0;
}

export function applyTargetMargin(row: DomainRateOverride, marginBps: number): DomainRateOverride {
  return {
    ...row,
    mode: 'fixed',
    registerPaise: priceForMargin(row.costRegisterPaise, marginBps) || row.registerPaise,
    renewPaise: priceForMargin(row.costRenewPaise, marginBps) || row.renewPaise,
    transferPaise: priceForMargin(row.costTransferPaise, marginBps) || row.transferPaise,
  };
}

export function summarizeEconomics(list: ExtensionEconomics[]) {
  const avg = (kind: DomainOperationKind) => {
    const rows = list.map((e) => e[kind]).filter((l) => l.marginBps !== null);
    return rows.length ? Math.round(rows.reduce((n, l) => n + l.marginBps!, 0) / rows.length) : null;
  };
  return {
    total: list.length,
    onSale: list.filter((e) => e.row.enabled).length,
    costed: list.filter((e) => e.register.cost > 0).length,
    promos: list.filter((e) => e.rate.promoEndsAt).length,
    floored: list.filter((e) => e.register.floored || e.renew.floored || e.transfer.floored).length,
    registerBps: avg('register'),
    renewBps: avg('renew'),
    transferBps: avg('transfer'),
  };
}

export const bpsLabel = (bps: number | null | undefined) => (bps == null ? '—' : `${(bps / 100).toFixed(1).replace(/\.0$/, '')}%`);

export type DomainSale = {
  orderId: string;
  serviceId: string | null;
  domain: string;
  planId: string;
  tld: string;
  email: string;
  kind: DomainOperationKind;
  years: number;
  status: string;
  paid: boolean;
  createdAt: string | null;
  listPaise: number;
  discountPaise: number;
  netPaise: number;
  taxPaise: number;
  totalPaise: number;
  costPaise: number;
  profitPaise: number;
  marginBps: number | null;
};

const PAID_STATUSES = new Set(['paid', 'provisioning', 'active', 'completed', 'fulfilled']);

export function isPaidOrder(status: unknown, paymentStatus: unknown): boolean {
  const s = String(status || '').toLowerCase();
  if (['cancelled', 'canceled', 'refunded', 'payment_failed', 'payment_cancelled', 'failed'].includes(s)) return false;
  return String(paymentStatus || '').toLowerCase() === 'paid' || PAID_STATUSES.has(s);
}

function parseNotes(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw !== 'string' || !raw.trim().startsWith('{')) return {};
  try { return JSON.parse(raw) as Record<string, unknown>; } catch { return {}; }
}

const paise = (rupees: unknown) => Math.round((Number(rupees) || 0) * 100);

/** Turn a domain order into a sale line. Cost uses the current registrar rate. */
export function domainSale(order: Record<string, unknown>, tld: DomainTld | undefined, row: DomainRateOverride | undefined, serviceId: string | null): DomainSale {
  const notes = parseNotes(order.notes);
  const quote = (notes.domain_quote && typeof notes.domain_quote === 'object' ? notes.domain_quote : {}) as Record<string, unknown>;
  const op = String(notes.domain_operation || '');
  const kind: DomainOperationKind = op === 'transfer' ? 'transfer' : op === 'renew' || order.renewal_service_id ? 'renew' : 'register';
  const years = Math.min(10, Math.max(1, Math.trunc(Number(notes.term_years || quote.years) || Math.round((Number(order.term_months) || 12) / 12) || 1)));
  const total = paise(order.total);
  const tax = paise(order.tax_amount);
  // Wallet credit is a payment method, so it still counts as revenue.
  const net = Math.max(0, total + paise(notes.credit_applied) - tax);
  const list = Number(quote.listPaise) || paise(order.subtotal) || net;
  const cost = row ? termCost(row, kind, years) : 0;
  const created = order.created_at ? new Date(order.created_at as string) : null;
  return {
    orderId: String(order.id),
    serviceId,
    domain: String(order.domain || ''),
    planId: tld?.planId || String(order.plan_id || ''),
    tld: tld?.tld || '',
    email: String(order.user_email || ''),
    kind,
    years,
    status: String(order.status || ''),
    paid: isPaidOrder(order.status, order.payment_status),
    createdAt: created && !Number.isNaN(created.getTime()) ? created.toISOString() : null,
    listPaise: list,
    discountPaise: Math.max(0, list - net),
    netPaise: net,
    taxPaise: tax,
    totalPaise: total,
    costPaise: cost,
    profitPaise: cost ? net - cost : 0,
    marginBps: cost && net > 0 ? Math.round(((net - cost) / net) * 10000) : null,
  };
}

export function sumSales(sales: DomainSale[]) {
  const paid = sales.filter((s) => s.paid);
  const costed = paid.filter((s) => s.costPaise > 0);
  const costedNet = costed.reduce((n, s) => n + s.netPaise, 0);
  const cost = costed.reduce((n, s) => n + s.costPaise, 0);
  return {
    orders: paid.length,
    unpaid: sales.length - paid.length,
    netPaise: paid.reduce((n, s) => n + s.netPaise, 0),
    discountPaise: paid.reduce((n, s) => n + s.discountPaise, 0),
    taxPaise: paid.reduce((n, s) => n + s.taxPaise, 0),
    costPaise: cost,
    profitPaise: costedNet - cost,
    costedOrders: costed.length,
    marginBps: costedNet > 0 ? Math.round(((costedNet - cost) / costedNet) * 10000) : null,
  };
}
