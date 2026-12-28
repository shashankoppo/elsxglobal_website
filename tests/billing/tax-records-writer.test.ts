import { describe, expect, it } from 'vitest';
import { writeTaxRecordForInvoice } from '@/lib/billing/taxRecords';

function memoryAdmin(invoice: Record<string, unknown> | null) {
  const taxRows: Record<string, unknown>[] = [];
  return {
    taxRows,
    from(table: string) {
      const api = {
        select() {
          return api;
        },
        eq() {
          return api;
        },
        limit() {
          if (table === 'tax_records') return Promise.resolve({ data: taxRows, error: null });
          return api;
        },
        maybeSingle: async () => {
          if (table === 'hosting_invoices') return { data: invoice, error: null };
          return { data: taxRows[0] || null, error: null };
        },
        insert: async (row: Record<string, unknown>) => {
          taxRows.push(row);
          return { error: null };
        },
        update() {
          return {
            eq: async () => ({ error: null }),
          };
        },
      };
      return api;
    },
  };
}

describe('tax record writer', () => {
  it('stores the invoice GST total and leaves the split at zero', async () => {
    const admin = memoryAdmin({
      id: 'inv-1',
      user_id: 'user-1',
      tax_amount: 18,
      buyer_gstin: '27AAAAA0000A1Z5',
      status: 'paid',
      paid_at: '2026-12-01T00:00:00.000Z',
    });
    await expect(writeTaxRecordForInvoice(admin, 'inv-1')).resolves.toBe(true);
    expect(admin.taxRows).toHaveLength(1);
    expect(admin.taxRows[0]).toMatchObject({
      invoice_id: 'inv-1',
      total_tax_paise: 1800,
      cgst_paise: 0,
      sgst_paise: 0,
      igst_paise: 0,
      tax_period: '2026-12',
    });
  });

  it('does not invent tax when the invoice has none', async () => {
    const admin = memoryAdmin({
      id: 'inv-2',
      user_id: 'user-1',
      tax_amount: 0,
      status: 'paid',
    });
    await expect(writeTaxRecordForInvoice(admin, 'inv-2')).resolves.toBe(false);
    expect(admin.taxRows).toHaveLength(0);
  });
});
