'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Ledger = {
  id: string;
  hours_included: number;
  hours_used: number;
  remaining: number;
  period_start?: string | null;
  period_end?: string | null;
  status?: string | null;
  plan_id?: string | null;
  entries?: Array<{ id: string; hours: number; note?: string | null; created_at?: string | null }>;
};

export default function PortalRetainersPage() {
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/portal/retainers')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        setLedgers(j.data || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Retainer hours</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Engineering hours included with retainer plans. Staff burn hours from Admin → Retainers. Empty means no
          retainer ledger on this account.
        </p>
        <p className="text-xs mt-2">
          <Link href="/portal/billing" className="text-signal underline">
            Billing
          </Link>
          {' · '}
          <Link href="/portal/credit-notes" className="text-signal underline">
            Credit notes
          </Link>
        </p>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      <div className="space-y-3">
        {ledgers.map((l) => (
          <div key={l.id} className="rounded-xl border border-border p-4 space-y-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="font-medium">{l.plan_id || 'Retainer'}</span>
              <span className="text-xs uppercase text-muted-foreground">{l.status || 'active'}</span>
            </div>
            <p className="text-sm">
              {l.remaining} remaining · {l.hours_used} used of {l.hours_included}
            </p>
            {(l.period_start || l.period_end) && (
              <p className="text-xs text-muted-foreground font-mono">
                {l.period_start ? new Date(l.period_start).toLocaleDateString() : '—'} →{' '}
                {l.period_end ? new Date(l.period_end).toLocaleDateString() : '—'}
              </p>
            )}
            {(l.entries || []).length > 0 ? (
              <ul className="pt-2 space-y-1 text-xs text-muted-foreground">
                {(l.entries || []).map((entry) => (
                  <li key={entry.id}>
                    {entry.hours}h · {entry.note || 'Hours recorded'} · {entry.created_at ? new Date(entry.created_at).toLocaleString('en-IN') : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No burn history is stored for this period yet.</p>
            )}
          </div>
        ))}
        {!loading && !error && ledgers.length === 0 && (
          <p className="text-sm text-muted-foreground">No retainer ledgers yet.</p>
        )}
      </div>
    </div>
  );
}
