export const dynamic = 'force-dynamic';

/**
 * GET /api/portal/usage/explorer
 * Signed-in usage_records only (RLS). Totals are stored amount_paise.
 * Unmetered products are labeled; empty meters stay empty.
 */

import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import {
  USAGE_ROW_LIMIT,
  clampUsageDays,
  currentRateCard,
  filterUsageRows,
  gstSplitPaise,
  isUsageInvoice,
  normalizeUsageRow,
  rollupUsage,
  sanitizeProductFilter,
  sanitizeUsageSearch,
  unmeteredCatalog,
  USAGE_PRODUCT_CATALOG,
  type InvoiceLink,
} from '@/lib/usage/explorer';

export async function GET(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  const url = new URL(request.url);
  const days = clampUsageDays(url.searchParams.get('days') || 30);
  const product = sanitizeProductFilter(url.searchParams.get('product'));
  const search = sanitizeUsageSearch(url.searchParams.get('q'));
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);

  try {
    const usageQuery = supabase
      .from('usage_records')
      .select(
        'id, product_type, amount_paise, quantity, unit, unit_price_paise, invoiced, created_at, billing_period_start, billing_period_end, service_id'
      )
      .eq('user_id', auth.user.id)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .limit(USAGE_ROW_LIMIT);

    const invoiceQuery = supabase
      .from('hosting_invoices')
      .select('id, invoice_number, status, total, tax_amount, created_at, payment_method, plan')
      .eq('user_id', auth.user.id)
      .order('created_at', { ascending: false })
      .limit(40);

    const [{ data: rawRows, error: usageErr }, { data: rawInvoices, error: invoiceErr }] = await Promise.all([
      usageQuery,
      invoiceQuery,
    ]);

    if (usageErr) {
      console.warn('[portal/usage/explorer] usage query failed');
      return err('USAGE_UNAVAILABLE', 'Unable to load usage', { status: 503 });
    }

    const normalized = (rawRows || [])
      .map((row) => normalizeUsageRow(row))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    const rows = filterUsageRows(normalized, { product, search });
    const rolled = rollupUsage(rows);
    const gst = gstSplitPaise(rolled.total_paise);

    const invoices: InvoiceLink[] = invoiceErr
      ? []
      : (rawInvoices || []).map((inv) => ({
          id: String(inv.id),
          invoice_number: typeof inv.invoice_number === 'string' ? inv.invoice_number : null,
          status: typeof inv.status === 'string' ? inv.status : null,
          total: inv.total == null || inv.total === '' ? null : Number(inv.total),
          tax_amount: inv.tax_amount == null || inv.tax_amount === '' ? null : Number(inv.tax_amount),
          created_at: typeof inv.created_at === 'string' ? inv.created_at : null,
          payment_method: typeof inv.payment_method === 'string' ? inv.payment_method : null,
          usage_invoice: isUsageInvoice(inv),
        }));

    return ok({
      days,
      since: since.toISOString(),
      product,
      search,
      total_paise: rolled.total_paise,
      uninvoiced_paise: rolled.uninvoiced_paise,
      invoiced_paise: rolled.invoiced_paise,
      gst,
      products: rolled.products,
      records: rows,
      record_count: rolled.record_count,
      truncated: (rawRows || []).length >= USAGE_ROW_LIMIT,
      catalog: USAGE_PRODUCT_CATALOG,
      unmetered: unmeteredCatalog(product),
      rate_card: currentRateCard(),
      invoices,
      invoices_unavailable: Boolean(invoiceErr),
    });
  } catch {
    return err('USAGE_UNAVAILABLE', 'Unable to load usage', { status: 500 });
  }
}
