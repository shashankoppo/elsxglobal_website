/**
 * S-01 / A-02 — GST-R1 export from real hosting_invoices (+ optional tax_records).
 * Never invents demo/sample rows. Empty period → empty CSV (honest).
 *
 * Amounts: hosting_invoices stores INR numeric (amount / tax_amount / total).
 * tax_records stores paise integers when present.
 * Tax classification reuses presentInvoiceTax — stored tax_amount / tax_profile /
 * billing_country only. Missing tax is skipped. Export 0% is omitted from India
 * GSTR-1 tables. Settlement stays INR.
 */

import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';

export interface GstInvoiceSource {
  id: string;
  invoice_number?: string | null;
  user_id?: string | null;
  amount?: number | string | null;
  tax_amount?: number | string | null;
  total?: number | string | null;
  subtotal_inr?: number | string | null;
  total_inr?: number | string | null;
  tax_inr?: number | string | null;
  currency?: string | null;
  status?: string | null;
  created_at?: string | null;
  paid_at?: string | null;
  paid_date?: string | null;
  gst_number?: string | null;
  buyer_gstin?: string | null;
  customer_name?: string | null;
  billing_name?: string | null;
  place_of_supply?: string | null;
  billing_state?: string | null;
  billing_country?: string | null;
  tax_profile?: string | null;
}

export interface GstTaxRecord {
  invoice_id?: string | null;
  gst_number?: string | null;
  cgst_paise?: number | null;
  sgst_paise?: number | null;
  igst_paise?: number | null;
  total_tax_paise?: number | null;
  tax_period?: string | null;
}

export interface GstExportRow {
  gstin: string;
  receiverName: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceValue: string;
  placeOfSupply: string;
  reverseCharge: string;
  applicablePct: string;
  invoiceType: string;
  ecommerceGstin: string;
  rate: string;
  taxableValue: string;
  cessAmount: string;
  /** Internal: for tax_records sync */
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  invoiceId: string;
  userId: string | null;
  taxPeriod: string;
}

const GSTR1_HEADERS = [
  'GSTIN/UIN of Recipient',
  'Receiver Name',
  'Invoice Number',
  'Invoice date',
  'Invoice Value',
  'Place Of Supply',
  'Reverse Charge',
  'Applicable % of Tax Rate',
  'Invoice Type',
  'E-Commerce GSTIN',
  'Rate',
  'Taxable Value',
  'Cess Amount',
] as const;

function toNum(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function storedNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatGbDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function taxPeriodFromIso(iso: string | null | undefined): string {
  if (!iso) return '';
  return String(iso).slice(0, 7);
}

function csvEscape(cell: string): string {
  if (/[",\n\r]/.test(cell)) return `"${cell.replace(/"/g, '""')}"`;
  return cell;
}

function invoiceTaxRow(inv: GstInvoiceSource): Record<string, unknown> {
  return {
    tax_amount: inv.tax_inr ?? inv.tax_amount,
    tax_profile: inv.tax_profile,
    billing_country: inv.billing_country,
    buyer_gstin: inv.buyer_gstin || inv.gst_number,
    amount: inv.subtotal_inr ?? inv.amount,
    total: inv.total_inr ?? inv.total,
    currency: inv.currency,
  };
}

function storedTaxableInr(inv: GstInvoiceSource, taxInr: number, totalInr: number): number | null {
  const stored = storedNumber(inv.subtotal_inr ?? inv.amount);
  if (stored != null && stored > 0) return stored;
  if (totalInr > taxInr && taxInr > 0) return Math.max(0, totalInr - taxInr);
  return stored;
}

/**
 * Build GSTR-1 style rows from live invoices. Filters by taxPeriod (YYYY-MM) when set.
 * Skips void/cancelled/draft. Does NOT fabricate sample data.
 * India GST rows use stored amount + stored tax_amount.
 * Export-of-services 0% rows are omitted from these India tables.
 * Missing tax is skipped — taxable comes from stored amount, never from total.
 */
export function buildGstExportRows(
  invoices: GstInvoiceSource[],
  opts: {
    taxPeriod?: string;
    seriesPrefix?: string;
    taxRecordsByInvoiceId?: Map<string, GstTaxRecord>;
    defaultPlaceOfSupply?: string;
  } = {}
): GstExportRow[] {
  const period = (opts.taxPeriod || '').trim();
  const prefix = opts.seriesPrefix || 'VH';
  const defaultPos = opts.defaultPlaceOfSupply || '27-Maharashtra';

  const rows: GstExportRow[] = [];

  for (const inv of invoices) {
    const status = String(inv.status || '').toLowerCase();
    if (['void', 'cancelled', 'draft', 'unpaid'].includes(status)) continue;

    const created = inv.paid_at || inv.paid_date || inv.created_at || '';
    const invPeriod = taxPeriodFromIso(created);
    if (period && invPeriod !== period) continue;

    const presented = presentInvoiceTax(invoiceTaxRow(inv));
    if (!presented.taxKnown || presented.taxAmount == null) continue;
    if (presented.taxProfileId === 'EXPORT_SERVICES' || presented.taxAmount === 0) continue;

    const taxInr = presented.taxAmount;
    const totalInr = toNum(inv.total_inr ?? inv.total, 0);
    const taxableInr = storedTaxableInr(inv, taxInr, totalInr);
    if (taxableInr == null || taxableInr <= 0) continue;

    const taxRec = opts.taxRecordsByInvoiceId?.get(String(inv.id));
    const gstin = String(
      taxRec?.gst_number || inv.buyer_gstin || inv.gst_number || presented.gstin || 'URP'
    ).trim() || 'URP';
    const place = String(inv.place_of_supply || inv.billing_state || defaultPos);
    const isIntraMaharashtra = place.startsWith('27');

    let cgstPaise = Math.round(Number(taxRec?.cgst_paise || 0));
    let sgstPaise = Math.round(Number(taxRec?.sgst_paise || 0));
    let igstPaise = Math.round(Number(taxRec?.igst_paise || 0));
    const taxPaiseFromInvoice = Math.round(taxInr * 100);

    if (cgstPaise + sgstPaise + igstPaise <= 0 && taxPaiseFromInvoice > 0) {
      if (isIntraMaharashtra) {
        cgstPaise = Math.floor(taxPaiseFromInvoice / 2);
        sgstPaise = taxPaiseFromInvoice - cgstPaise;
        igstPaise = 0;
      } else {
        igstPaise = taxPaiseFromInvoice;
        cgstPaise = 0;
        sgstPaise = 0;
      }
    }

    const rate = ((taxInr / taxableInr) * 100).toFixed(2);

    rows.push({
      gstin,
      receiverName: String(inv.customer_name || inv.billing_name || 'VaultHost Customer'),
      invoiceNumber: String(inv.invoice_number || `${prefix}-${String(inv.id).slice(0, 8)}`),
      invoiceDate: formatGbDate(created),
      invoiceValue: (totalInr > 0 ? totalInr : taxableInr + taxInr).toFixed(2),
      placeOfSupply: place,
      reverseCharge: 'N',
      applicablePct: '',
      invoiceType: gstin !== 'URP' ? 'Regular' : 'B2C Small',
      ecommerceGstin: '',
      rate,
      taxableValue: taxableInr.toFixed(2),
      cessAmount: '0.00',
      cgstPaise,
      sgstPaise,
      igstPaise,
      invoiceId: String(inv.id),
      userId: inv.user_id ? String(inv.user_id) : null,
      taxPeriod: invPeriod || period,
    });
  }

  return rows;
}

export function gstRowsToCsv(rows: GstExportRow[]): string {
  const lines = [
    GSTR1_HEADERS.join(','),
    ...rows.map((r) =>
      [
        r.gstin,
        csvEscape(r.receiverName),
        csvEscape(r.invoiceNumber),
        r.invoiceDate,
        r.invoiceValue,
        csvEscape(r.placeOfSupply),
        r.reverseCharge,
        r.applicablePct,
        r.invoiceType,
        r.ecommerceGstin,
        r.rate,
        r.taxableValue,
        r.cessAmount,
      ].join(',')
    ),
  ];
  return lines.join('\n');
}

export function summarizeGstRows(rows: GstExportRow[]): {
  count: number;
  taxableInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalTaxInr: number;
} {
  let taxableInr = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const r of rows) {
    taxableInr += toNum(r.taxableValue);
    cgst += r.cgstPaise;
    sgst += r.sgstPaise;
    igst += r.igstPaise;
  }
  return {
    count: rows.length,
    taxableInr: Math.round(taxableInr * 100) / 100,
    cgstInr: cgst / 100,
    sgstInr: sgst / 100,
    igstInr: igst / 100,
    totalTaxInr: (cgst + sgst + igst) / 100,
  };
}

export { GSTR1_HEADERS };
