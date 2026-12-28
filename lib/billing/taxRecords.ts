/**
 * Persist stored invoice GST totals into tax_records.
 * Never invents a CGST/SGST/IGST split from place of supply.
 * Split columns stay 0 so GSTR-1 labels the split as not stored.
 */

type TaxAdmin = {
  from: (table: string) => any;
};

function taxPeriodFromIso(iso: unknown): string {
  const raw = String(iso || '');
  if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7);
  return new Date().toISOString().slice(0, 7);
}

export async function writeTaxRecordForInvoice(admin: TaxAdmin, invoiceId: string): Promise<boolean> {
  const id = String(invoiceId || '').trim();
  if (!id) return false;

  const withPaidDate = await admin
    .from('hosting_invoices')
    .select('id, user_id, tax_amount, buyer_gstin, status, paid_at, paid_date, created_at')
    .eq('id', id)
    .maybeSingle();
  const invoice = withPaidDate.error
    ? (await admin
        .from('hosting_invoices')
        .select('id, user_id, tax_amount, buyer_gstin, status, paid_at, created_at')
        .eq('id', id)
        .maybeSingle()).data
    : withPaidDate.data;
  if (!invoice?.id || !invoice.user_id) return false;

  const status = String(invoice.status || '').toLowerCase();
  if (!['paid', 'refunded'].includes(status)) return false;

  const taxInr = Number(invoice.tax_amount);
  if (!Number.isFinite(taxInr) || taxInr <= 0) return false;

  const payload = {
    invoice_id: invoice.id,
    user_id: invoice.user_id,
    gst_number: invoice.buyer_gstin || null,
    total_tax_paise: Math.round(taxInr * 100),
    tax_period: taxPeriodFromIso(invoice.paid_at || invoice.paid_date || invoice.created_at),
  };

  const { data: existingRows } = await admin
    .from('tax_records')
    .select('id')
    .eq('invoice_id', invoice.id)
    .limit(1);
  const existing = Array.isArray(existingRows) ? existingRows[0] : existingRows;

  if (existing?.id) {
    const { error } = await admin
      .from('tax_records')
      .update({
        gst_number: payload.gst_number,
        total_tax_paise: payload.total_tax_paise,
        tax_period: payload.tax_period,
      })
      .eq('id', existing.id);
    return !error;
  }

  const { error } = await admin.from('tax_records').insert({
    ...payload,
    cgst_paise: 0,
    sgst_paise: 0,
    igst_paise: 0,
  });
  return !error;
}
