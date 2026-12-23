/**
 * Usage / cost explorer — roll up stored usage_records only.
 * Never invents quantities, never paints unmetered products as ₹0 telemetry.
 * Amounts stay integer paise. GST 18% is indicative until a usage invoice stores tax.
 */

import { METER_RATE_CARD, type MeterRateProduct } from '@/lib/orchestration/meterRates';
import { GST_RATE, GST_RATE_PERCENT } from '@/lib/pricing/types';

export const USAGE_PERIOD_DAYS = [7, 30, 90] as const;
export const USAGE_ROW_LIMIT = 2000;

export type MeterCoverage = 'metered' | 'unmetered';

export type UsageProductCatalogEntry = {
  id: string;
  label: string;
  coverage: MeterCoverage;
  unit: string | null;
  note: string;
  rateProduct: MeterRateProduct | null;
};

/** Writers that currently persist usage_records. Rate cards alone are not meters. */
export const USAGE_PRODUCT_CATALOG: readonly UsageProductCatalogEntry[] = [
  {
    id: 'storage',
    label: 'Object storage',
    coverage: 'metered',
    unit: 'gb_hours',
    note: 'Hourly collectors write GB-hours from active storage inventory.',
    rateProduct: 'storage',
  },
  {
    id: 'tunnels',
    label: 'Tunnels',
    coverage: 'metered',
    unit: 'tunnel_hours',
    note: 'Hourly collectors write tunnel-hours from active tunnels.',
    rateProduct: 'tunnels',
  },
  {
    id: 'ai_tokens',
    label: 'AI tokens',
    coverage: 'metered',
    unit: 'tokens',
    note: 'Successful AI gateway completions write token counts.',
    rateProduct: 'ai_tokens',
  },
  {
    id: 'workers',
    label: 'Workers',
    coverage: 'unmetered',
    unit: 'requests',
    note: 'Request volume is not collected. A deploy is not recorded as requests.',
    rateProduct: 'workers',
  },
  {
    id: 'containers',
    label: 'Containers',
    coverage: 'unmetered',
    unit: 'pod_hours',
    note: 'Container runtime is not metered on this control plane.',
    rateProduct: 'containers',
  },
  {
    id: 'pages',
    label: 'Pages',
    coverage: 'unmetered',
    unit: null,
    note: 'Pages projects are inventory only. Bandwidth and builds are not metered.',
    rateProduct: null,
  },
  {
    id: 'queues',
    label: 'Queues',
    coverage: 'unmetered',
    unit: null,
    note: 'Queue message counts are not metered.',
    rateProduct: null,
  },
  {
    id: 'kv',
    label: 'KV',
    coverage: 'unmetered',
    unit: null,
    note: 'KV is account inventory. Reads and writes are not metered.',
    rateProduct: null,
  },
  {
    id: 'dns',
    label: 'DNS',
    coverage: 'unmetered',
    unit: null,
    note: 'DNS zones are inventory. Query volume is not metered.',
    rateProduct: null,
  },
  {
    id: 'managed_db',
    label: 'Managed databases',
    coverage: 'unmetered',
    unit: null,
    note: 'No dedicated database-hour meter writes usage_records.',
    rateProduct: 'managed_db',
  },
  {
    id: 'cdn_gb',
    label: 'CDN',
    coverage: 'unmetered',
    unit: 'gb',
    note: 'CDN policy CRUD exists. Edge GB transfer is not metered.',
    rateProduct: 'cdn_gb',
  },
  {
    id: 'waf_requests',
    label: 'WAF',
    coverage: 'unmetered',
    unit: 'requests',
    note: 'WAF policy CRUD exists. Request volume is not metered.',
    rateProduct: 'waf_requests',
  },
  {
    id: 'bandwidth',
    label: 'Bandwidth',
    coverage: 'unmetered',
    unit: 'gb',
    note: 'Egress is not collected as usage_records.',
    rateProduct: 'bandwidth',
  },
];

export type StoredUsageRow = {
  id?: unknown;
  user_id?: unknown;
  product_type?: unknown;
  quantity?: unknown;
  unit?: unknown;
  unit_price_paise?: unknown;
  amount_paise?: unknown;
  invoiced?: unknown;
  service_id?: unknown;
  billing_period_start?: unknown;
  billing_period_end?: unknown;
  created_at?: unknown;
};

export type ExplorerUsageRow = {
  id: string;
  product_type: string;
  quantity: number;
  unit: string;
  unit_price_paise: number | null;
  amount_paise: number;
  invoiced: boolean;
  service_id: string | null;
  billing_period_start: string | null;
  billing_period_end: string | null;
  created_at: string | null;
  registry_unit_price_paise: number | null;
};

export type ProductRollup = {
  product_type: string;
  label: string;
  coverage: MeterCoverage | 'recorded';
  quantity: number;
  unit: string;
  amount_paise: number;
  records: number;
  registry_unit_price_paise: number | null;
};

export type RateCardRow = {
  product_type: string;
  label: string;
  unit: string | null;
  unit_price_paise: number;
  coverage: MeterCoverage;
};

export type InvoiceLink = {
  id: string;
  invoice_number: string | null;
  status: string | null;
  total: number | null;
  tax_amount: number | null;
  created_at: string | null;
  payment_method: string | null;
  usage_invoice: boolean;
};

const PRODUCT_IDS = new Set(USAGE_PRODUCT_CATALOG.map((p) => p.id));

export function clampUsageDays(raw: unknown): number {
  const n = Number(raw);
  if (n === 7 || n === 30 || n === 90) return n;
  if (Number.isFinite(n)) return Math.min(Math.max(Math.round(n), 1), 90);
  return 30;
}

export function sanitizeProductFilter(raw: unknown): string | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase();
  if (!value || value === 'all') return null;
  if (!/^[a-z0-9_]{1,40}$/.test(value)) return null;
  return value;
}

export function sanitizeUsageSearch(raw: unknown): string {
  return String(raw || '')
    .trim()
    .slice(0, 80);
}

export function catalogEntry(productType: string): UsageProductCatalogEntry | undefined {
  return USAGE_PRODUCT_CATALOG.find((p) => p.id === productType);
}

export function integerPaise(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n);
}

export function registryUnitPricePaise(productType: string): number | null {
  const entry = catalogEntry(productType);
  const key = (entry?.rateProduct || productType) as MeterRateProduct;
  if (key in METER_RATE_CARD) return METER_RATE_CARD[key];
  return null;
}

export function currentRateCard(): RateCardRow[] {
  return USAGE_PRODUCT_CATALOG.filter((p) => p.rateProduct).map((p) => ({
    product_type: p.id,
    label: p.label,
    unit: p.unit,
    unit_price_paise: METER_RATE_CARD[p.rateProduct as MeterRateProduct],
    coverage: p.coverage,
  }));
}

export function gstSplitPaise(taxablePaise: number): {
  taxable_paise: number;
  gst_paise: number;
  gst_rate_percent: number;
  total_with_gst_paise: number;
} {
  const taxable = Math.max(0, Math.round(taxablePaise));
  const gst = Math.round(taxable * GST_RATE);
  return {
    taxable_paise: taxable,
    gst_paise: gst,
    gst_rate_percent: GST_RATE_PERCENT,
    total_with_gst_paise: taxable + gst,
  };
}

export function normalizeUsageRow(row: StoredUsageRow): ExplorerUsageRow | null {
  const id = typeof row.id === 'string' ? row.id : '';
  if (!id) return null;
  const product = String(row.product_type || 'other');
  const amount = integerPaise(row.amount_paise);
  if (amount == null) return null;
  const quantity = Number(row.quantity);
  return {
    id,
    product_type: product,
    quantity: Number.isFinite(quantity) ? quantity : 0,
    unit: String(row.unit || ''),
    unit_price_paise: integerPaise(row.unit_price_paise),
    amount_paise: amount,
    invoiced: Boolean(row.invoiced),
    service_id: typeof row.service_id === 'string' ? row.service_id : null,
    billing_period_start: typeof row.billing_period_start === 'string' ? row.billing_period_start : null,
    billing_period_end: typeof row.billing_period_end === 'string' ? row.billing_period_end : null,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    registry_unit_price_paise: registryUnitPricePaise(product),
  };
}

export function rowMatchesSearch(row: ExplorerUsageRow, query: string): boolean {
  if (!query) return true;
  const hay = [row.product_type, row.unit, row.service_id, row.id, catalogEntry(row.product_type)?.label]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(query.toLowerCase());
}

export function filterUsageRows(
  rows: ExplorerUsageRow[],
  opts: { product?: string | null; search?: string }
): ExplorerUsageRow[] {
  const product = opts.product || null;
  const search = opts.search || '';
  return rows.filter((row) => {
    if (product && row.product_type !== product) return false;
    return rowMatchesSearch(row, search);
  });
}

export function rollupUsage(rows: ExplorerUsageRow[]): {
  products: ProductRollup[];
  total_paise: number;
  uninvoiced_paise: number;
  invoiced_paise: number;
  record_count: number;
} {
  const byProduct = new Map<string, ProductRollup>();
  let total = 0;
  let uninvoiced = 0;
  let invoiced = 0;

  for (const row of rows) {
    total += row.amount_paise;
    if (row.invoiced) invoiced += row.amount_paise;
    else uninvoiced += row.amount_paise;

    const existing = byProduct.get(row.product_type);
    if (existing) {
      existing.quantity += row.quantity;
      existing.amount_paise += row.amount_paise;
      existing.records += 1;
      if (!existing.unit && row.unit) existing.unit = row.unit;
      continue;
    }
    const catalog = catalogEntry(row.product_type);
    byProduct.set(row.product_type, {
      product_type: row.product_type,
      label: catalog?.label || row.product_type,
      coverage: catalog?.coverage || 'recorded',
      quantity: row.quantity,
      unit: row.unit,
      amount_paise: row.amount_paise,
      records: 1,
      registry_unit_price_paise: row.registry_unit_price_paise,
    });
  }

  const products = Array.from(byProduct.values()).sort((a, b) => b.amount_paise - a.amount_paise);
  return {
    products,
    total_paise: total,
    uninvoiced_paise: uninvoiced,
    invoiced_paise: invoiced,
    record_count: rows.length,
  };
}

export function isUsageInvoice(row: {
  invoice_number?: unknown;
  payment_method?: unknown;
  plan?: unknown;
}): boolean {
  const number = String(row.invoice_number || '');
  const method = String(row.payment_method || '');
  const plan = String(row.plan || '');
  return number.startsWith('VH-USAGE-') || method.startsWith('usage_meter:') || /usage/i.test(plan);
}

export function unmeteredCatalog(productFilter?: string | null): UsageProductCatalogEntry[] {
  return USAGE_PRODUCT_CATALOG.filter((p) => {
    if (p.coverage !== 'unmetered') return false;
    if (productFilter && p.id !== productFilter) return false;
    return true;
  });
}

export function knownProductId(id: string | null): boolean {
  if (!id) return true;
  return PRODUCT_IDS.has(id);
}
