'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { CONTACT } from '@/lib/contact';
import { formatDateTime, formatInr, formatPaise } from '@/lib/i18n';
import { USAGE_PERIOD_DAYS, USAGE_PRODUCT_CATALOG } from '@/lib/usage/explorer';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { bucketSumsByDay } from '@/lib/portal/desk-series';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';

const DESK_WORKFLOW_ID = 'usage';

type Tab = 'overview' | 'records' | 'rates' | 'invoices';

type ProductRow = {
  product_type: string;
  label: string;
  coverage: string;
  quantity: number;
  unit: string;
  amount_paise: number;
  records: number;
  registry_unit_price_paise: number | null;
};

type UsageRow = {
  id: string;
  product_type: string;
  quantity: number;
  unit: string;
  unit_price_paise: number | null;
  amount_paise: number;
  invoiced: boolean;
  service_id: string | null;
  created_at: string | null;
  registry_unit_price_paise: number | null;
};

type Unmetered = {
  id: string;
  label: string;
  note: string;
};

type InvoiceLink = {
  id: string;
  invoice_number: string | null;
  status: string | null;
  amount: number | null;
  total: number | null;
  tax_amount: number | null;
  billing_country: string | null;
  tax_profile: string | null;
  buyer_gstin: string | null;
  created_at: string | null;
  usage_invoice: boolean;
};

type ExplorerTax = {
  taxable_paise: number;
  tax_paise: number | null;
  tax_known: boolean;
  tax_rate_percent: number | null;
  source: string;
  tax_line_label: string;
  note: string;
  billing_country: string | null;
  tax_profile_id: string | null;
};

type Explorer = {
  days: number;
  total_paise: number;
  uninvoiced_paise: number;
  invoiced_paise: number;
  tax: ExplorerTax;
  products: ProductRow[];
  records: UsageRow[];
  record_count: number;
  truncated: boolean;
  unmetered: Unmetered[];
  rate_card: Array<{ product_type: string; label: string; unit: string | null; unit_price_paise: number; coverage: string }>;
  invoices: InvoiceLink[];
  invoices_unavailable: boolean;
};

async function fetchDesk(path: string, init?: RequestInit) {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 30_000);
  try {
    return await fetch(path, { ...init, cache: 'no-store', signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function tabFromLeaf(pathname: string, explicit?: string): Tab {
  const raw = (explicit || pathname.replace(/^\/portal\/usage\/?/, '') || 'overview').split('/')[0];
  if (raw === 'records' || raw === 'query') return 'records';
  if (raw === 'rates' || raw === 'settings') return 'rates';
  if (raw === 'invoices') return 'invoices';
  return 'overview';
}

const TAB_HREF: Record<Tab, string> = {
  overview: '/portal/usage',
  records: '/portal/usage/records',
  rates: '/portal/usage/rates',
  invoices: '/portal/usage/invoices',
};

export function UsageDesk({ initialLeaf }: { initialLeaf?: string }) {
  const pathname = usePathname() || '/portal/usage';
  const tab = tabFromLeaf(pathname, initialLeaf);
  const unknownLeaf = Boolean(
    initialLeaf && !['overview', 'records', 'query', 'rates', 'settings', 'invoices', 'alerts'].includes(initialLeaf)
  );

  const [data, setData] = useState<Explorer | null>(null);
  const [days, setDays] = useState(30);
  const [product, setProduct] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ days: String(days) });
    if (product !== 'all') params.set('product', product);
    if (appliedSearch) params.set('q', appliedSearch);
    try {
      const res = await fetchDesk(`/api/portal/usage/explorer?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setData(null);
        setError('Sign in required to load usage.');
        return;
      }
      if (!res.ok) {
        setData(null);
        setError(apiError(json, 'Usage could not be loaded.'));
        return;
      }
      setData((json.data || json) as Explorer);
    } catch {
      setData(null);
      setError('Usage could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [days, product, appliedSearch]);

  useDeskSync({ path: '/portal/usage', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const usageInvoices = useMemo(
    () => (data?.invoices || []).filter((inv) => inv.usage_invoice),
    [data]
  );
  const otherInvoices = useMemo(
    () => (data?.invoices || []).filter((inv) => !inv.usage_invoice).slice(0, 5),
    [data]
  );

  const selectedUnmetered = product !== 'all' && USAGE_PRODUCT_CATALOG.find((p) => p.id === product)?.coverage === 'unmetered';

  return (
    <div className="space-y-5">
      <BillingDeskTabs />
      <ConsolePageHeader
        title="Usage & cost"
        description="Stored meter spend for this account. Empty windows stay empty."
        breadcrumbs={[
          { href: '/portal/billing', label: 'Billing' },
          { label: 'Usage & cost' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
        }
        metrics={
          data && !loading
            ? data.record_count === 0
              ? [
                  { label: 'Metered total (ex-tax)', value: 'No meter rows' },
                  { label: 'Uninvoiced', value: 'No meter rows' },
                  { label: data.tax.tax_line_label, value: 'No meter rows' },
                  { label: 'Records', value: 0 },
                ]
              : [
                  { label: 'Metered total (ex-tax)', value: formatPaise(data.total_paise) },
                  { label: 'Uninvoiced', value: formatPaise(data.uninvoiced_paise), tone: data.uninvoiced_paise ? 'warn' : 'default' },
                  {
                    label: data.tax.tax_line_label,
                    value: data.tax.tax_known && data.tax.tax_paise != null ? formatPaise(data.tax.tax_paise) : 'Tax not yet stored',
                  },
                  { label: 'Records', value: data.record_count },
                ]
            : undefined
        }
      />

      <ConsoleToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search product, unit, service, or row id"
      >
        <label className="text-xs text-text-muted-v4 flex items-center gap-2">
          Period
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded border border-hairline bg-ink px-2 py-1.5 text-sm"
          >
            {USAGE_PERIOD_DAYS.map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-text-muted-v4 flex items-center gap-2">
          Product
          <select
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="rounded border border-hairline bg-ink px-2 py-1.5 text-sm"
          >
            <option value="all">All products</option>
            {USAGE_PRODUCT_CATALOG.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
                {p.coverage === 'unmetered' ? ' · not metered' : ''}
              </option>
            ))}
          </select>
        </label>
        <ConsoleBtn
          onClick={() => setAppliedSearch(search.trim())}
          disabled={loading}
        >
          Apply search
        </ConsoleBtn>
      </ConsoleToolbar>

      <ProviderStatusBanner
        connected={Boolean(data) && !error}
        provider="Usage meters"
        detail="This desk reads stored usage_records only. Empty windows stay empty."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter
          label="Metered total (ex-tax)"
          value={data && !loading && data.record_count > 0 ? formatPaise(data.total_paise) : null}
          unavailable={loading ? 'Loading stored meter rows' : data && data.record_count === 0 ? 'No meter rows' : 'Unavailable'}
        />
        <HonestMeter
          label="Uninvoiced"
          value={data && !loading && data.record_count > 0 ? formatPaise(data.uninvoiced_paise) : null}
          unavailable={loading ? 'Loading stored meter rows' : data && data.record_count === 0 ? 'No meter rows' : 'Unavailable'}
        />
        <HonestMeter
          label={data?.tax.tax_line_label || 'Tax'}
          value={
            data && !loading && data.record_count > 0 && data.tax.tax_known && data.tax.tax_paise != null
              ? formatPaise(data.tax.tax_paise)
              : null
          }
          unavailable={
            loading ? 'Loading stored meter rows' : data ? (data.record_count === 0 ? 'No meter rows' : 'Tax not yet stored') : 'Unavailable'
          }
        />
        <HonestMeter
          label="Meter rows"
          value={data && !loading ? data.record_count : null}
          unavailable={loading ? 'Loading stored meter rows' : 'Unavailable'}
        />
      </div>

      {error ? (
        <div className="text-sm text-red-400 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
          <p>{error}</p>
          <ConsoleBtn className="mt-2" onClick={() => void load()}>
            Retry
          </ConsoleBtn>
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading stored meter rows…
        </p>
      ) : null}

      {unknownLeaf ? (
        <ConsoleEmpty title="Unknown usage leaf" hint="Open Overview, Records, Rates, or Invoices." />
      ) : null}

      {initialLeaf === 'alerts' ? (
        <ConsoleEmpty
          title="Alert rules live on Notifications"
          hint="Usage stores meter rows. Threshold rules evaluate those rows on the alerts leaf."
          action={
            <Link href="/portal/notifications/alerts" className="text-signal underline">
              Open alert rules
            </Link>
          }
        />
      ) : null}

      {!loading && data && !unknownLeaf && initialLeaf !== 'alerts' ? (
        <>
          <ConsoleTabs
            items={[
              { href: TAB_HREF.overview, label: 'Overview', active: tab === 'overview' },
              { href: TAB_HREF.records, label: 'Records', active: tab === 'records' },
              { href: TAB_HREF.rates, label: 'Rates', active: tab === 'rates' },
              { href: TAB_HREF.invoices, label: 'Invoices', active: tab === 'invoices' },
            ]}
          />

          {tab === 'overview' ? (
            <>
              <ConsoleDisclosure title="Tax and billing notes">
                <p className="text-xs text-text-muted-v4">
                  {data.tax.note} Closed usage invoices collect from the wallet first, then a Razorpay payment link.{' '}
                  <Link href="/portal/billing" className="text-signal underline">
                    Open invoices
                  </Link>
                  . Questions: {CONTACT.email.general}.
                </p>
              </ConsoleDisclosure>

              {data.truncated ? (
                <p className="text-xs text-amber-400">This window returned the latest {data.record_count} stored rows. Narrow the period or product filter.</p>
              ) : null}

              {selectedUnmetered ? (
                <ConsoleEmpty
                  title="Not metered"
                  hint={USAGE_PRODUCT_CATALOG.find((p) => p.id === product)?.note}
                />
              ) : data.record_count === 0 ? (
                <ConsoleEmpty
                  title="No metered usage in this window"
                  hint="Collectors and AI token writes create rows when those products actually run. An empty list means no usage_records were stored — not a zeroed chart."
                />
              ) : (
                <>
                  <DeskBarChart
                    title="Stored quantity by day"
                    points={bucketSumsByDay(data.records)}
                    emptyHint="No stored usage timestamps in this window. Empty stays empty."
                  />
                  <div className="rounded-xl border border-hairline overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-white/5 text-left text-xs text-text-muted-v4">
                        <tr>
                          <th className="px-3 py-2 font-medium">Product</th>
                          <th className="px-3 py-2 font-medium text-right">Qty</th>
                          <th className="px-3 py-2 font-medium text-right">Stored amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.products.map((p) => (
                          <tr key={p.product_type} className="border-t border-hairline">
                            <td className="px-3 py-2 font-medium">{p.label}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {p.quantity} {p.unit}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatPaise(p.amount_paise)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          ) : null}

          {tab === 'records' ? (
            selectedUnmetered ? (
              <ConsoleEmpty
                title="Not metered"
                hint={USAGE_PRODUCT_CATALOG.find((p) => p.id === product)?.note}
              />
            ) : data.record_count === 0 ? (
              <ConsoleEmpty
                title="No metered usage in this window"
                hint="Empty stays empty until a writer records usage."
              />
            ) : (
              <div className="rounded-xl border border-hairline overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-white/5 text-left text-text-muted-v4">
                    <tr>
                      <th className="px-3 py-2 font-medium">When</th>
                      <th className="px-3 py-2 font-medium">Product</th>
                      <th className="px-3 py-2 font-medium">Qty</th>
                      <th className="px-3 py-2 font-medium">Recorded rate</th>
                      <th className="px-3 py-2 font-medium text-right">Amount</th>
                      <th className="px-3 py-2 font-medium">Invoiced</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.map((row) => (
                      <tr key={row.id} className="border-t border-hairline">
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.created_at ? formatDateTime(row.created_at) : 'Date not stored'}
                        </td>
                        <td className="px-3 py-2 font-mono">{row.product_type}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {row.quantity} {row.unit}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {row.unit_price_paise == null ? 'Rate not stored' : `${row.unit_price_paise} paise`}
                          {row.registry_unit_price_paise != null &&
                          row.unit_price_paise != null &&
                          row.unit_price_paise !== row.registry_unit_price_paise
                            ? ` · now ${row.registry_unit_price_paise}`
                            : ''}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatPaise(row.amount_paise)}</td>
                        <td className="px-3 py-2">{row.invoiced ? 'yes' : 'no'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : null}

          {tab === 'rates' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-hairline overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-white/5 text-left text-text-muted-v4">
                    <tr>
                      <th className="px-3 py-2 font-medium">Product</th>
                      <th className="px-3 py-2 font-medium">Coverage</th>
                      <th className="px-3 py-2 font-medium text-right">Paise / unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rate_card.map((row) => (
                      <tr key={row.product_type} className="border-t border-hairline">
                        <td className="px-3 py-2">
                          {row.label}
                          {row.unit ? ` · ${row.unit}` : ''}
                        </td>
                        <td className="px-3 py-2">{row.coverage === 'metered' ? 'Meter writes exist' : 'Rate only — not metered'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{row.unit_price_paise}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ConsoleDisclosure title="Products that are not metered here">
                <p className="text-xs text-text-muted-v4">
                  These products have control-plane inventory or a rate card. They do not write live usage telemetry here.
                </p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {data.unmetered.map((item) => (
                    <li key={item.id} className="rounded-lg border border-dashed border-hairline p-3">
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-xs text-text-muted-v4 mt-1">{item.note}</p>
                    </li>
                  ))}
                </ul>
              </ConsoleDisclosure>
            </div>
          ) : null}

          {tab === 'invoices' ? (
            <section className="space-y-2">
              {data.invoices_unavailable ? (
                <p className="text-sm text-text-muted-v4">Invoices could not be loaded. Usage rows are independent of that list.</p>
              ) : (
                <>
                  {usageInvoices.length === 0 ? (
                    <p className="text-sm text-text-muted-v4 rounded-lg border border-dashed border-hairline p-4">
                      No usage invoices are stored yet. The daily usage job closes meters into a payable invoice.{' '}
                      <Link href="/portal/billing" className="text-signal underline">
                        Billing
                      </Link>
                    </p>
                  ) : (
                    usageInvoices.map((inv) => {
                      const storedTax = presentInvoiceTax(inv);
                      return (
                        <article key={inv.id} className="rounded-lg border border-hairline p-3 text-sm flex flex-wrap justify-between gap-2">
                          <div>
                            <p className="font-medium">{inv.invoice_number || `Invoice ${inv.id.slice(0, 8)}`}</p>
                            <p className="text-xs text-text-muted-v4">
                              {inv.status || 'status not stored'}
                              {inv.created_at ? ` · ${formatDateTime(inv.created_at)}` : ''}
                              {storedTax.taxKnown && storedTax.taxAmount != null
                                ? ` · ${storedTax.taxLineLabel} · tax stored ${formatInr(storedTax.taxAmount)}`
                                : ' · tax not yet stored'}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-3">
                            <Link href={`/portal/invoice/${inv.id}`} className="text-signal underline">
                              Open invoice
                            </Link>
                            {!['paid', 'void', 'cancelled', 'refunded'].includes(String(inv.status || '').toLowerCase()) ? (
                              <PayInvoiceButton invoiceId={inv.id} />
                            ) : null}
                          </div>
                        </article>
                      );
                    })
                  )}
                  {otherInvoices.length > 0 ? (
                    <p className="text-xs text-text-muted-v4">
                      Other invoices live on{' '}
                      <Link href="/portal/billing" className="text-signal underline">
                        Billing
                      </Link>
                      .
                    </p>
                  ) : null}
                </>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
