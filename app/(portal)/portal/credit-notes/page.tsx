'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Note = {
  id: string;
  order_id?: string | null;
  invoice_id?: string | null;
  amount: number;
  reason?: string | null;
  refund_reference?: string | null;
  created_at: string;
};

export default function PortalCreditNotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/portal/credit-notes')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        setNotes(j.creditNotes || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Credit notes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Refund credit notes for your account. Amounts are stored as invoice currency units from the refunded order.
          Empty is honest — not a sample ledger.
        </p>
        <p className="text-xs mt-2">
          <Link href="/portal/invoice" className="text-signal underline">
            Invoices
          </Link>
          {' · '}
          <Link href="/portal/retainers" className="text-signal underline">
            Retainer hours
          </Link>
        </p>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      <div className="rounded-xl border border-border overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2">PDF</th>
            </tr>
          </thead>
          <tbody>
            {notes.map((n) => (
              <tr key={n.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
                  {new Date(n.created_at).toLocaleDateString()}
                </td>
                <td className="px-3 py-2">₹{Number(n.amount).toLocaleString('en-IN')}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground max-w-[14rem] truncate">
                  {n.reason || '—'}
                </td>
                <td className="px-3 py-2">
                  <a href={`/api/portal/credit-notes/${n.id}`} className="text-signal underline text-xs">
                    Download
                  </a>
                </td>
              </tr>
            ))}
            {!loading && !error && notes.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-muted-foreground text-sm">
                  No credit notes on this account.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
