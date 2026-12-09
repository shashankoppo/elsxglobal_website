'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type AppRow = {
  id: string;
  program: string;
  company_name: string;
  contact_email: string;
  jurisdiction: string;
  tax_id: string;
  status: string;
  regions?: string | null;
  message?: string | null;
};

export default function AdminPartnersPage() {
  const [rows, setRows] = useState<AppRow[]>([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [payout, setPayout] = useState({ resellerId: '', amountPaise: '', note: '' });

  async function load() {
    const res = await adminFetch('list-partner-applications');
    const json = await res.json().catch(() => ({}));
    setRows((json as { applications?: AppRow[] }).applications || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function review(id: string, status: 'approved' | 'rejected' | 'review') {
    const res = await adminFetch('review-partner-application', { id, status, review_note: note });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    setMsg(`Marked ${status}`);
    await load();
  }

  return (
    <div className="p-6 space-y-4 max-w-5xl">
      <h1 className="text-xl font-semibold">Partner applications</h1>
      <p className="text-sm text-muted-foreground">
        Reseller, infrastructure, and delivery applications. Approval records the decision. Authorizing a reseller account still happens in Billing when the contact is a portal user.
      </p>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Review note (optional, applied to the next decision)"
        className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        rows={2}
      />
      <form
        className="grid gap-2 sm:grid-cols-3 rounded border border-border p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch('/api/reseller/console', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'record_payout',
              resellerId: payout.resellerId,
              amountPaise: Number(payout.amountPaise),
              note: payout.note,
            }),
          });
          const json = await res.json().catch(() => ({}));
          setMsg(json.message || json.error || 'Payout was not recorded');
        }}
      >
        <h2 className="sm:col-span-3 text-sm font-semibold">Record a reseller payout</h2>
        <input required value={payout.resellerId} onChange={(e) => setPayout({ ...payout, resellerId: e.target.value })} placeholder="Reseller id" className="rounded border border-border bg-background px-3 py-2 text-sm" />
        <input required value={payout.amountPaise} onChange={(e) => setPayout({ ...payout, amountPaise: e.target.value })} placeholder="Amount in paise" className="rounded border border-border bg-background px-3 py-2 text-sm" />
        <input required minLength={8} value={payout.note} onChange={(e) => setPayout({ ...payout, note: e.target.value })} placeholder="What was paid, and how" className="rounded border border-border bg-background px-3 py-2 text-sm" />
        <button type="submit" className="sm:col-span-3 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black">Record payout</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      <div className="space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="rounded border border-border p-4 space-y-2">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{row.company_name}</strong>
              <span className="text-xs font-mono uppercase">{row.status}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {row.program} · {row.jurisdiction} · {row.tax_id} · {row.contact_email}
            </p>
            {row.regions && <p className="text-sm">{row.regions}</p>}
            {row.message && <p className="text-sm text-muted-foreground">{row.message}</p>}
            <div className="flex gap-2">
              <button type="button" className="text-xs rounded bg-green-600/20 px-2 py-1" onClick={() => review(row.id, 'approved')}>Approve</button>
              <button type="button" className="text-xs rounded bg-amber-600/20 px-2 py-1" onClick={() => review(row.id, 'review')}>In review</button>
              <button type="button" className="text-xs rounded bg-red-600/20 px-2 py-1" onClick={() => review(row.id, 'rejected')}>Reject</button>
            </div>
          </article>
        ))}
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No applications yet.</p>}
      </div>
    </div>
  );
}
