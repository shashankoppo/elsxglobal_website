import { describe, expect, it } from 'vitest';
import {
  clampUsageDays,
  currentRateCard,
  filterUsageRows,
  gstSplitPaise,
  isUsageInvoice,
  normalizeUsageRow,
  registryUnitPricePaise,
  rollupUsage,
  sanitizeProductFilter,
  unmeteredCatalog,
} from '@/lib/usage/explorer';
import { GST_RATE_PERCENT } from '@/lib/pricing/types';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

describe('usage explorer honesty', () => {
  it('clamps period to 7 / 30 / 90 and rejects junk product ids', () => {
    expect(clampUsageDays(7)).toBe(7);
    expect(clampUsageDays('90')).toBe(90);
    expect(clampUsageDays('nope')).toBe(30);
    expect(sanitizeProductFilter('STORAGE')).toBe('storage');
    expect(sanitizeProductFilter('all')).toBeNull();
    expect(sanitizeProductFilter('../etc')).toBeNull();
  });

  it('drops rows without a stored amount instead of inventing zeros', () => {
    expect(
      normalizeUsageRow({
        id: 'row-1',
        product_type: 'storage',
        quantity: 2,
        amount_paise: null,
      })
    ).toBeNull();
    const row = normalizeUsageRow({
      id: 'row-2',
      product_type: 'storage',
      quantity: 2,
      unit: 'gb_hours',
      unit_price_paise: 3,
      amount_paise: 6,
      invoiced: false,
    });
    expect(row?.amount_paise).toBe(6);
  });

  it('rolls up stored paise only and keeps unmetered products off the spend table', () => {
    const rows = [
      normalizeUsageRow({
        id: 'a',
        product_type: 'storage',
        quantity: 10,
        unit: 'gb_hours',
        amount_paise: 40,
        invoiced: false,
      })!,
      normalizeUsageRow({
        id: 'b',
        product_type: 'tunnels',
        quantity: 2,
        unit: 'tunnel_hours',
        amount_paise: 10,
        invoiced: true,
      })!,
    ];
    const filtered = filterUsageRows(rows, { product: 'storage', search: 'gb' });
    expect(filtered).toHaveLength(1);
    const rolled = rollupUsage(rows);
    expect(rolled.total_paise).toBe(50);
    expect(rolled.uninvoiced_paise).toBe(40);
    expect(rolled.invoiced_paise).toBe(10);
    expect(rolled.products.map((p) => p.product_type).sort()).toEqual(['storage', 'tunnels']);
    expect(unmeteredCatalog().some((p) => p.id === 'pages')).toBe(true);
    expect(unmeteredCatalog('pages')).toHaveLength(1);
    expect(rollupUsage([]).total_paise).toBe(0);
    expect(rollupUsage([]).record_count).toBe(0);
  });

  it('uses registry rates and 18% GST without treating rate cards as spend', () => {
    expect(registryUnitPricePaise('storage')).toBe(resolveMeterUnitPricePaise('storage'));
    expect(registryUnitPricePaise('pages')).toBeNull();
    const card = currentRateCard();
    expect(card.find((r) => r.product_type === 'tunnels')?.coverage).toBe('metered');
    expect(card.find((r) => r.product_type === 'workers')?.coverage).toBe('unmetered');
    const gst = gstSplitPaise(10000);
    expect(gst.gst_rate_percent).toBe(GST_RATE_PERCENT);
    expect(gst.gst_paise).toBe(1800);
    expect(gst.total_with_gst_paise).toBe(11800);
  });

  it('identifies usage invoices from stored invoice fields', () => {
    expect(isUsageInvoice({ invoice_number: 'VH-USAGE-202612-ABC' })).toBe(true);
    expect(isUsageInvoice({ payment_method: 'usage_meter:storage' })).toBe(true);
    expect(isUsageInvoice({ invoice_number: 'VH-2026-1', payment_method: 'razorpay' })).toBe(false);
  });
});
