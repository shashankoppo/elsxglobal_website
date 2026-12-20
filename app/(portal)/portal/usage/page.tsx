'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPaise } from '@/lib/i18n';

type ProductRow = {
  product_type: string;
  amount_paise: number;
  amount_inr: number;
  quantity: number;
  records: number;
};

type Explorer = {
  days: number;
  total_paise: number;
  uninvoiced_paise: number;
  products: ProductRow[];
  record_count: number;
};

export default function PortalUsageExplorerPage() {
  const [data, setData] = useState<Explorer | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    fetch(`/api/portal/usage/explorer?days=${days}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        if (!cancelled) setData(j.data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load');
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Usage & cost</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Metered usage from your account. Settlement is always INR.{' '}
            <Link href="/portal/billing" className="text-signal underline">
              Billing
            </Link>
          </p>
        </div>
        <label className="text-sm">
          <span className="text-muted-foreground mr-2">Window</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded border px-2 py-1.5 bg-background"
          >
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-border p-4">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total</p>
              <p className="text-lg font-semibold mt-1">{formatPaise(data.total_paise)}</p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Uninvoiced</p>
              <p className="text-lg font-semibold mt-1">{formatPaise(data.uninvoiced_paise)}</p>
              <p className="text-[10px] text-muted-foreground mt-1">
                Not auto-charged. Staff closes this via invoice-unbilled-usage — see{' '}
                <a href="/portal/billing" className="underline text-signal">
                  Billing
                </a>
                .
              </p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Records</p>
              <p className="text-lg font-semibold mt-1">{data.record_count}</p>
            </div>
          </div>

          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium text-right">Qty</th>
                  <th className="px-3 py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {!data.products.length && (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                      No metered usage in this window.
                    </td>
                  </tr>
                )}
                {data.products.map((p) => (
                  <tr key={p.product_type} className="border-t border-border">
                    <td className="px-3 py-2 font-mono text-xs">{p.product_type}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.quantity}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPaise(p.amount_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
