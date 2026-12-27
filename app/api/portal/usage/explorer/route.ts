export const dynamic = 'force-dynamic';

/**
 * GET /api/portal/usage/explorer
 * Signed-in usage_records only (RLS). Totals are stored amount_paise.
 * Unmetered products are labeled; empty meters stay empty.
 * Tax is quoted from the stored buyer country / profile, or read from usage invoices.
 */

import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import {
  resolveUsageInvoiceBuyerTax,
  type StoredBuyerTaxRow,
} from '@/lib/billing/usageInvoice';
import {
  USAGE_ROW_LIMIT,
  clampUsageDays,
  currentRateCard,
  filterUsageRows,
  isUsageInvoice,
  normalizeUsageRow,
  rollupUsage,
  sanitizeProductFilter,
  sanitizeUsageSearch,
  unmeteredCatalog,
  USAGE_PRODUCT_CATALOG,
  type InvoiceLink,
} from '@/lib/usage/explorer';
import { presentUsageExplorerTax } from '@/lib/usage/explorerTax';
import { listBillingOwnerIds } from '@/lib/portal/serviceAccess';

function storedNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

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
    const ownerIds = await listBillingOwnerIds(supabase, auth.user.id);
    const usageQuery = supabase
      .from('usage_records')
      .select(
        'id, product_type, amount_paise, quantity, unit, unit_price_paise, invoiced, created_at, billing_period_start, billing_period_end, service_id'
      )
      .in('user_id', ownerIds)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .limit(USAGE_ROW_LIMIT);

    const invoiceQuery = supabase
      .from('hosting_invoices')
      .select(
        'id, invoice_number, status, amount, total, tax_amount, billing_country, tax_profile, buyer_gstin, created_at, payment_method, plan'
      )
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(40);

    const orderQuery = supabase
      .from('hosting_orders')
      .select('billing_country, tax_profile, buyer_gstin')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const [
      { data: rawRows, error: usageErr },
      { data: rawInvoices, error: invoiceErr },
      { data: lastOrder },
    ] = await Promise.all([usageQuery, invoiceQuery, orderQuery]);

    if (usageErr) {
      console.warn('[portal/usage/explorer] usage query failed');
      return err('USAGE_UNAVAILABLE', 'Unable to load usage', { status: 503 });
    }

    const normalized = (rawRows || [])
      .map((row) => normalizeUsageRow(row))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    const rows = filterUsageRows(normalized, { product, search });
    const rolled = rollupUsage(rows);

    const invoices: InvoiceLink[] = invoiceErr
      ? []
      : (rawInvoices || []).map((inv) => ({
          id: String(inv.id),
          invoice_number: typeof inv.invoice_number === 'string' ? inv.invoice_number : null,
          status: typeof inv.status === 'string' ? inv.status : null,
          amount: storedNumber(inv.amount),
          total: storedNumber(inv.total),
          tax_amount: storedNumber(inv.tax_amount),
          billing_country: typeof inv.billing_country === 'string' ? inv.billing_country : null,
          tax_profile: typeof inv.tax_profile === 'string' ? inv.tax_profile : null,
          buyer_gstin: typeof inv.buyer_gstin === 'string' ? inv.buyer_gstin : null,
          created_at: typeof inv.created_at === 'string' ? inv.created_at : null,
          payment_method: typeof inv.payment_method === 'string' ? inv.payment_method : null,
          usage_invoice: isUsageInvoice(inv),
        }));

    const lastInvoiceTax = (rawInvoices || [])[0] as StoredBuyerTaxRow | undefined;
    const buyer = resolveUsageInvoiceBuyerTax(
      (lastOrder as StoredBuyerTaxRow | null) || null,
      lastInvoiceTax || null
    );
    const tax = presentUsageExplorerTax({
      uninvoicedPaise: rolled.uninvoiced_paise,
      invoicedPaise: rolled.invoiced_paise,
      buyer,
      invoices,
    });

    return ok({
      days,
      since: since.toISOString(),
      product,
      search,
      total_paise: rolled.total_paise,
      uninvoiced_paise: rolled.uninvoiced_paise,
      invoiced_paise: rolled.invoiced_paise,
      tax,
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
