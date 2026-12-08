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
