import { describe, expect, it } from 'vitest';
import {
  enrichInvoice,
  formatInvoiceInr,
  invoicesToCsv,
  reconstructInvoiceGst,
  summarizeInvoices,
} from '@/lib/admin/invoiceDesk';
import {
  enrichPlan,
  groupPlans,
  isRetiredPlan,
  mergeCatalogPlans,
  normalizePlanPayload,
} from '@/lib/admin/planDesk';

describe('admin invoice desk', () => {
  it('fills tax and customer from the order when the invoice row is thin', () => {
    const row = enrichInvoice(
      { id: 'inv-1', amount: 55917, tax_amount: 0, total: 65982, status: 'paid', currency: 'INR' },
      { user_email: 'buyer@example.com', plan_name: 'VPS Standard', tax_amount: 10065, subtotal: 55917, total: 65982 }
    );
    expect(row.customer_email).toBe('buyer@example.com');
    expect(row.display_tax).toBe(10065);
    expect(row.tax_missing).toBe(true);
    expect(row.gst_repairable).toBe(true);
  });

  it('does not reconstruct 18% GST when the invoice and order both omit tax', () => {
    const gst = reconstructInvoiceGst({ amount: 2960, tax_amount: 0, total: 2960, currency: 'INR', billing_country: 'IN' });
    expect(gst).toBeNull();
  });

  it('does not reconstruct GST from an amount and total split', () => {
    const gst = reconstructInvoiceGst({ amount: 55917, tax_amount: 0, total: 65982, currency: 'INR', billing_country: 'IN' });
    expect(gst).toBeNull();
  });

  it('does not flag credit notes as missing GST', () => {
    const row = enrichInvoice({
      invoice_number: 'CN-0047677667',
      amount: -65982,
      tax_amount: 0,
      total: -65982,
      status: 'refunded',
      currency: 'INR',
    });
    expect(row.kind).toBe('credit');
    expect(row.tax_missing).toBe(false);
    expect(formatInvoiceInr(-0.986)).toBe('-₹0.99');
  });

  it('summarizes segments from live rows only', () => {
    const summary = summarizeInvoices([
      enrichInvoice({ invoice_number: 'INV-1', status: 'paid', total: 100, tax_amount: 18, currency: 'INR' }),
      enrichInvoice({ invoice_number: 'CN-1', status: 'void', total: -50, tax_amount: 0, currency: 'INR' }),
    ]);
    expect(summary.paid).toBe(1);
    expect(summary.void).toBe(1);
    expect(summary.credits).toBe(1);
    expect(summary.paidTotal).toBe(100);
    const due = summarizeInvoices([
      enrichInvoice({ invoice_number: 'INV-2', status: 'pending', total: 100, wallet_applied_paise: 2500, tax_amount: 18, currency: 'INR' }),
    ]);
    expect(due.outstandingTotal).toBe(75);
    expect(invoicesToCsv([enrichInvoice({ invoice_number: 'INV-1', status: 'paid', total: 100 })])).toContain('INV-1');
  });
});

describe('admin plan desk', () => {
  it('marks retired catalog rows and groups by category', () => {
    expect(isRetiredPlan({ name: 'Tunnel Free (Retired)', is_active: false })).toBe(true);
    const grouped = groupPlans([
      enrichPlan({ id: 'vps-standard', name: 'VPS Standard', tier: 'standard', price_monthly: 2960, sort_order: 2 }),
      enrichPlan({ id: 'custom-lab', name: 'Lab', tier: 'custom', category: 'vps', price_monthly: 1, sort_order: 1 }),
    ]);
    expect(grouped.some((g) => g.category === 'vps')).toBe(true);
  });

  it('coerces Postgres numeric strings so plan saves do not 500', () => {
    const payload = normalizePlanPayload({
      name: 'VPS Standard',
      tier: 'standard',
      price_monthly: '2960',
      price_annual: '29600',
      features: 'NVMe\nRoot access',
      is_active: true,
    });
    expect(payload.price_monthly).toBe(2960);
    expect(payload.features).toEqual(['NVMe', 'Root access']);
  });

  it('surfaces registry SKUs that are missing from hosting_plans', () => {
    const merged = mergeCatalogPlans([]);
    expect(merged.some((plan) => plan.id === 'vps-standard' && plan.missing_from_db)).toBe(true);
  });
});
