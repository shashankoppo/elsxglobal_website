/**
 * Admin invoice desk helpers. hosting_invoices amounts are INR rupees.
 * Tax display prefers stored tax_amount / tax_profile. Missing tax is not rebuilt as 18%.
 */

import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';

export type InvoiceRow = Record<string, unknown>;

export function invoiceMoney(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function roundInr(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatInvoiceInr(value: unknown): string {
  const n = invoiceMoney(value);
  const abs = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `-₹${abs}` : `₹${abs}`;
}

export function invoiceSegment(status: unknown): string {
  return String(status || 'unknown').toLowerCase();
}

export function invoiceKind(invoice: InvoiceRow): 'invoice' | 'credit' {
  const number = String(invoice.invoice_number || '');
  if (number.startsWith('CN-') || invoiceMoney(invoice.total) < 0) return 'credit';
  return 'invoice';
}

export function isDomesticInr(invoice: InvoiceRow, order?: InvoiceRow | null): boolean {
  const currency = String(invoice.currency || order?.currency || 'INR').toUpperCase();
  if (currency !== 'INR') return false;
  const country = String(invoice.billing_country || order?.billing_country || '').trim().toUpperCase();
  if (!country) return false;
  return country === 'IN' || country === 'IND' || country === 'INDIA';
}

export function reconstructInvoiceGst(
  invoice: InvoiceRow,
  order?: InvoiceRow | null
): { amount: number; tax: number; total: number; source: 'order' | 'split' } | null {
  if (invoiceKind(invoice) === 'credit') return null;
  const invoiceTax = invoiceMoney(invoice.tax_amount);
  if (invoiceTax > 0) return null;

  const orderTax = invoiceMoney(order?.tax_amount);
  if (orderTax > 0) {
    const amount = invoiceMoney(order?.subtotal) || invoiceMoney(invoice.amount);
    const total = invoiceMoney(order?.total) || invoiceMoney(invoice.total) || amount + orderTax;
    return { amount, tax: orderTax, total, source: 'order' };
  }

  const amount = invoiceMoney(invoice.amount);
  const total = invoiceMoney(invoice.total);
  if (total > amount && amount > 0) {
    return { amount, tax: roundInr(total - amount), total, source: 'split' };
  }

  return null;
}

export function enrichInvoice(
  invoice: InvoiceRow,
  order?: InvoiceRow | null
): InvoiceRow {
  const kind = invoiceKind(invoice);
  const taxFromInvoice = invoiceMoney(invoice.tax_amount);
  const taxFromOrder = invoiceMoney(order?.tax_amount);
  const presented = presentInvoiceTax(invoice, order);
  const reconstructed = taxFromInvoice > 0 ? null : reconstructInvoiceGst(invoice, order);
  const amount = invoiceMoney(invoice.amount) || invoiceMoney(order?.subtotal) || invoiceMoney(order?.amount);
  const total = invoiceMoney(invoice.total) || invoiceMoney(order?.total);
  const storedExportZero = presented.taxKnown && presented.taxAmount === 0;
  const tax = presented.taxKnown
    ? Number(presented.taxAmount)
    : reconstructed?.tax || 0;
  const taxUnavailable = kind === 'invoice' && !presented.taxKnown && !reconstructed;
  const status = invoiceSegment(invoice.status);
  const taxMissing =
    kind === 'invoice' &&
    taxFromInvoice === 0 &&
    !storedExportZero &&
    total > 0 &&
    status !== 'void' &&
    status !== 'cancelled';
  return {
    ...invoice,
    kind,
    customer_email: invoice.customer_email || order?.user_email || null,
    plan_name: invoice.plan_name || order?.plan_name || null,
    plan_id: invoice.plan_id || order?.plan_id || null,
    buyer_gstin: invoice.buyer_gstin || order?.buyer_gstin || presented.gstin || null,
    billing_country: presented.billingCountry || invoice.billing_country || order?.billing_country || null,
    tax_profile: presented.taxProfileId || invoice.tax_profile || order?.tax_profile || null,
    tax_line_label: presented.taxLineLabel,
    invoice_note: presented.invoiceNote,
    display_amount: amount,
    display_tax: taxUnavailable ? null : tax,
    display_total: total || amount + (taxUnavailable ? 0 : tax),
    invoice_tax: taxFromInvoice,
    tax_missing: taxMissing,
    tax_unavailable: taxUnavailable,
    gst_repairable: Boolean(taxMissing && reconstructed),
    gst_source: reconstructed?.source || (taxFromInvoice > 0 ? 'invoice' : taxFromOrder > 0 ? 'order-display' : storedExportZero ? 'export-zero' : null),
    order_status: order?.status || null,
    payment_status: order?.payment_status || null,
  };
}

export function summarizeInvoices(rows: InvoiceRow[]) {
  const summary = {
    count: rows.length,
    invoices: 0,
    credits: 0,
    paid: 0,
    unpaid: 0,
    void: 0,
    refunded: 0,
    taxMissing: 0,
    paidTotal: 0,
    outstandingTotal: 0,
  };
  for (const row of rows) {
    const status = invoiceSegment(row.status);
    const total = invoiceMoney(row.display_total ?? row.total);
    if (invoiceKind(row) === 'credit') summary.credits += 1;
    else summary.invoices += 1;
    if (status === 'paid') {
      summary.paid += 1;
      summary.paidTotal += total;
    } else if (status === 'void' || status === 'cancelled') {
      summary.void += 1;
    } else if (status === 'refunded') {
      summary.refunded += 1;
    } else {
      summary.unpaid += 1;
      summary.outstandingTotal += total;
    }
    if (row.tax_missing) summary.taxMissing += 1;
  }
  return summary;
}

export function invoicesToCsv(rows: InvoiceRow[]): string {
  const header = [
    'invoice_number',
    'kind',
    'customer_email',
    'plan_name',
    'order_id',
    'amount',
    'tax_amount',
    'total',
    'status',
    'gstin',
    'created_at',
  ];
  const escape = (value: unknown) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [header.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.invoice_number,
        row.kind || invoiceKind(row),
        row.customer_email,
        row.plan_name,
        row.order_id,
        row.display_amount ?? row.amount,
        row.tax_unavailable ? 'unavailable' : (row.display_tax ?? row.tax_amount),
        row.display_total ?? row.total,
        row.status,
        row.buyer_gstin,
        row.created_at,
      ]
        .map(escape)
        .join(',')
    );
  }
  return lines.join('\n');
}
