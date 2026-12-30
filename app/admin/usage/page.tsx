'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { Loader2, RefreshCw, FileText, Gauge } from 'lucide-react';
import { formatPaise } from '@/lib/i18n';
import { USAGE_PERIOD_DAYS, USAGE_PRODUCT_CATALOG } from '@/lib/usage/explorer';

type UsageRow = {
  id: string;
  user_id: string;
  product_type: string;
  quantity: number;
  unit: string;
  amount_paise: number;
  invoiced: boolean;
  created_at: string;
};

export default function AdminUsagePage() {
  const context = useAdmin();
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [summary, setSummary] = useState<{
    shown: number;
    days?: number;
    totalPaiseInPage?: number;
    unbilledInPage: number;
    unbilledPaiseInPage: number;
  } | null>(null);
  const [days, setDays] = useState(30);
  const [product, setProduct] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setBusy('load');
    setError('');
    const res = await adminFetch('list-usage-summary', {
      limit: 500,
      days,
      productType: product,
      q: appliedSearch,
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    setLoaded(true);
    if (!res.ok) {
      setRows([]);
      setSummary(null);
      setError((json as { error?: string }).error || 'Failed to load usage');
      return;
    }
    setRows((json as { rows?: UsageRow[] }).rows || []);
    setSummary((json as { summary?: typeof summary }).summary || null);
  }, [days, product, appliedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const unmetered = useMemo(
    () => USAGE_PRODUCT_CATALOG.filter((p) => p.coverage === 'unmetered'),
    []
  );

  async function runCollectors() {
    setBusy('collect');
    setMsg('');
    const res = await adminFetch('run-meter-collectors', {});
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Collector failed');
      return;
    }
    const j = json as { storageTicks?: number; tunnelTicks?: number; failed?: number };
    setMsg(
      `Collectors ran · storage ticks ${j.storageTicks ?? 0} · tunnel ticks ${j.tunnelTicks ?? 0} · failed ${j.failed ?? 0}`
    );
    await load();
  }

  async function invoiceUnbilled(dryRun: boolean) {
    if (!dryRun && !window.confirm('Commit invoices for unbilled usage? This writes hosting invoices, then collection tries the wallet and a Razorpay payment link.')) return;
    setBusy(dryRun ? 'dry' : 'invoice');
    setMsg('');
    const res = await adminFetch('invoice-unbilled-usage', { dryRun, limit: 500 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Invoice action failed');
      return;
    }
    const j = json as {
      recordsInvoiced?: number;
      users?: number;
      totalPaise?: number;
      invoiceIds?: string[];
      dryRun?: boolean;
    };
    setMsg(
      `${j.dryRun ? 'Dry-run' : 'Committed'}: ${j.recordsInvoiced ?? 0} rows / ${j.users ?? 0} users / ${formatPaise(
        j.totalPaise || 0
      )} ex-tax · invoices ${j.invoiceIds?.length ?? 0}. Tax is stored on the invoice from the buyer country / tax profile. Collection uses the wallet, then a Razorpay payment link.`
    );
    if (!dryRun) await load();
  }

  const deskUsage = useAutoDesk(rows, 'usage', { source: rows });
  if (!context) return null;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Gauge className="h-5 w-5 text-signal" /> Usage metering desk
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Live writers: storage and tunnel hourly collectors, plus AI tokens from successful gateway chat. Pages,
          containers, queues, KV, and worker request volume are not metered. Invoice unbilled writes{' '}
          <code>hosting_invoices</code>, then collection tries the wallet and a Razorpay payment link. Empty after collect means no stored ticks.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 items-end">
        <label className="text-xs text-muted-foreground">
          Period
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-1 block rounded border px-2 py-1.5 text-sm bg-background"
          >
            {[...USAGE_PERIOD_DAYS, 180, 365].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Product
          <select
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="mt-1 block rounded border px-2 py-1.5 text-sm bg-background"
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
        <label className="text-xs text-muted-foreground flex-1 min-w-[12rem]">
          Search
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="User, product, unit, or row id"
            className="mt-1 block w-full rounded border px-2 py-1.5 text-sm bg-background"
          />
        </label>
        <button
          type="button"
          className="rounded border px-3 py-1.5 text-sm"
          onClick={() => setAppliedSearch(search.trim())}
        >
          Apply search
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void load()}
          className="rounded border px-3 py-1.5 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy === 'load' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void runCollectors()}
          className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
        >
          {busy === 'collect' ? 'Running…' : 'Run meter collectors'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void invoiceUnbilled(true)}
          className="rounded border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {busy === 'dry' ? '…' : 'Dry-run invoice unbilled'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void invoiceUnbilled(false)}
          className="rounded border border-amber-500/40 px-3 py-1.5 text-sm disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <FileText className="h-3.5 w-3.5" />
          {busy === 'invoice' ? '…' : 'Commit invoice unbilled'}
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      {busy === 'load' && !loaded ? (
        <p className="text-sm text-muted-foreground inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading stored usage_records…
        </p>
      ) : null}

      {summary && (
        <p className="text-xs font-mono text-muted-foreground">
          Shown {summary.shown}
          {summary.days ? ` · ${summary.days}d` : ''} · stored total {formatPaise(summary.totalPaiseInPage || 0)} ·
          unbilled in page {summary.unbilledInPage} · {formatPaise(summary.unbilledPaiseInPage)}
        </p>
      )}

      <div className="rounded-xl border border-border overflow-x-auto">
        <AutoToolbar desk={deskUsage} noSearch />
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Qty</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Invoiced</th>
            </tr>
          </thead>
          <tbody>
            {deskUsage.visible.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono whitespace-nowrap">
                  {r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : 'Date not stored'}
                </td>
                <td className="px-3 py-2 font-mono">{r.user_id ? `${r.user_id.slice(0, 8)}…` : '—'}</td>
                <td className="px-3 py-2">{r.product_type}</td>
                <td className="px-3 py-2">
                  {r.quantity} {r.unit}
                </td>
                <td className="px-3 py-2">
                  {r.amount_paise == null ? 'Amount not stored' : formatPaise(Number(r.amount_paise))}
                </td>
                <td className="px-3 py-2">{r.invoiced ? 'yes' : 'no'}</td>
              </tr>
            ))}
            {loaded && !error && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-muted-foreground">
                  {USAGE_PRODUCT_CATALOG.find((p) => p.id === product)?.coverage === 'unmetered'
                    ? `${USAGE_PRODUCT_CATALOG.find((p) => p.id === product)?.label} is not metered. No synthetic zeros are shown as telemetry.`
                    : appliedSearch
                      ? 'No usage records match this search in the selected window.'
                      : 'No usage_records in this window. Empty after collect means no active storage/tunnels or AI token writes — not a zeroed cost chart.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <DeskPager desk={deskUsage} />
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Not metered</h2>
        <ul className="text-xs text-muted-foreground space-y-1">
          {unmetered.map((p) => (
            <li key={p.id}>
              {p.label}: {p.note}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
