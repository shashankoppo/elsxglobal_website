'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { RefreshCw, Loader2 } from 'lucide-react';

type Note = {
  id: string;
  user_id?: string;
  order_id?: string | null;
  invoice_id?: string | null;
  amount?: number;
  reason?: string | null;
  refund_reference?: string | null;
  created_at: string;
};

export default function AdminCreditNotesPage() {
  const context = useAdmin();
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setMsg('');
    const res = await adminFetch('list-credit-notes', {});
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed');
      return;
    }
    setNotes(((json as { data?: Note[] }).data || []) as Note[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = notes.filter((n) => {
    const hay = `${n.id} ${n.user_id || ''} ${n.order_id || ''} ${n.invoice_id || ''} ${n.reason || ''} ${n.refund_reference || ''} ${n.amount || ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  const deskCreditNotes = useAutoDesk(visible, 'credit-notes', { source: notes });
  if (!context) return null;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Credit notes</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Exceptional refund credit notes. Empty is honest — not sample GST rows.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="rounded border px-3 py-1.5 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search user, order, invoice, reason, or refund ref"
        className="w-full max-w-md rounded border border-border bg-background px-3 py-2 text-sm"
      />
      <div className="rounded-xl border border-border overflow-x-auto">
        <AutoToolbar desk={deskCreditNotes} noSearch />
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Order</th>
              <th className="px-3 py-2">Invoice</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2">Refund ref</th>
            </tr>
          </thead>
          <tbody>
            {deskCreditNotes.visible.map((n) => (
              <tr key={n.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono whitespace-nowrap">
                  {new Date(n.created_at).toLocaleString()}
                </td>
                <td className="px-3 py-2 font-mono">
                  {n.user_id ? (
                    <a className="underline" href={`/admin/users/?user=${encodeURIComponent(n.user_id)}`}>{n.user_id.slice(0, 8)}…</a>
                  ) : '—'}
                </td>
                <td className="px-3 py-2">₹{Number(n.amount || 0).toLocaleString('en-IN')}</td>
                <td className="px-3 py-2 font-mono">
                  {n.order_id ? (
                    <a className="underline" href={`/admin/orders/?q=${encodeURIComponent(n.order_id)}`}>{n.order_id.slice(0, 8)}</a>
                  ) : '—'}
                </td>
                <td className="px-3 py-2 font-mono">
                  {n.invoice_id ? (
                    <a className="underline" href={`/admin/invoices/?q=${encodeURIComponent(n.invoice_id)}`}>{n.invoice_id.slice(0, 8)}</a>
                  ) : '—'}
                </td>
                <td className="px-3 py-2 max-w-[12rem] truncate">{n.reason || '—'}</td>
                <td className="px-3 py-2 font-mono">{n.refund_reference || '—'}</td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-muted-foreground">
                  {notes.length ? 'No credit notes match this search.' : 'No credit notes.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <DeskPager desk={deskCreditNotes} />
      </div>
    </div>
  );
}
