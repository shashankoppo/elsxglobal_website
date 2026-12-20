'use client';

import { useCallback, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { Loader2, RefreshCw, FileText, Gauge } from 'lucide-react';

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
    unbilledInPage: number;
    unbilledPaiseInPage: number;
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setBusy('load');
    setMsg('');
    const res = await adminFetch('list-usage-summary', { limit: 100 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed to load usage');
      return;
    }
    setRows((json as { rows?: UsageRow[] }).rows || []);
    setSummary((json as { summary?: typeof summary }).summary || null);
  }, []);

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
      `${j.dryRun ? 'Dry-run' : 'Committed'}: ${j.recordsInvoiced ?? 0} rows / ${j.users ?? 0} users / ₹${(
        (j.totalPaise || 0) / 100
      ).toFixed(2)} · invoices ${j.invoiceIds?.length ?? 0}. Does not charge Razorpay.`
    );
    if (!dryRun) await load();
  }

  if (!context) return null;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Gauge className="h-5 w-5 text-signal" /> Usage metering desk
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Hourly collectors write storage + tunnel ticks. AI tokens write from successful gateway chat. Invoice
          unbilled creates <code>hosting_invoices</code> only — no auto Razorpay charge.
        </p>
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

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      {summary && (
        <p className="text-xs font-mono text-muted-foreground">
          Shown {summary.shown} · unbilled in page {summary.unbilledInPage} · ₹
          {(summary.unbilledPaiseInPage / 100).toFixed(2)}
        </p>
      )}

      <div className="rounded-xl border border-border overflow-x-auto">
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
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono whitespace-nowrap">
                  {new Date(r.created_at).toLocaleString()}
                </td>
                <td className="px-3 py-2 font-mono">{r.user_id.slice(0, 8)}…</td>
                <td className="px-3 py-2">{r.product_type}</td>
                <td className="px-3 py-2">
                  {r.quantity} {r.unit}
                </td>
                <td className="px-3 py-2">₹{(Number(r.amount_paise) / 100).toFixed(2)}</td>
                <td className="px-3 py-2">{r.invoiced ? 'yes' : 'no'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-muted-foreground">
                  No rows loaded yet — click Refresh. Empty after collect means no active storage/tunnels (honest).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
