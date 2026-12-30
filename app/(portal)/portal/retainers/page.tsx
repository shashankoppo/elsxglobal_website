'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'usage';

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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/portal/retainers', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Retainer hours could not be loaded.');
      setError('');
      setLedgers(Array.isArray(json.data) ? json.data : []);
    } catch (e: unknown) {
      setLedgers([]);
      setError(e instanceof Error ? e.message : 'Retainer hours could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remaining = ledgers.reduce((sum, row) => sum + Number(row.remaining || 0), 0);
  const used = ledgers.reduce((sum, row) => sum + Number(row.hours_used || 0), 0);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Retainer hours"
        description="Engineering hours included with retainer plans. Staff burn hours from Admin → Retainers. Empty means no retainer ledger on this account."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Retainers' }]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={!error}
        provider="Retainer ledgers"
        detail="Hours come from stored retainer ledgers and burn entries. This desk does not invent remaining hours."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Ledgers" value={loading || error ? null : ledgers.length} />
        <HonestMeter label="Hours remaining" value={loading || error ? null : remaining} />
        <HonestMeter label="Hours used" value={loading || error ? null : used} />
      </div>
      <p className="text-xs">
        <Link href="/portal/billing" className="text-signal underline">Billing</Link>
        {' · '}
        <Link href="/portal/credit-notes" className="text-signal underline">Credit notes</Link>
      </p>
      {loading ? <p className="text-sm text-text-muted-v4">Loading retainer ledgers…</p> : null}
      {error ? (
        <ConsoleEmpty title="Retainer hours could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && ledgers.length === 0 ? (
        <ConsoleEmpty title="No retainer ledgers yet" hint="Empty stays empty until a retainer plan writes a ledger." />
      ) : null}
      <div className="space-y-3">
        {ledgers.map((ledger) => (
          <div key={ledger.id} className="rounded-xl border border-hairline p-4 space-y-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="font-medium">{ledger.plan_id || 'Retainer'}</span>
              <span className="text-xs uppercase text-text-muted-v4">{ledger.status || 'active'}</span>
            </div>
            <p className="text-sm">
              {ledger.remaining} remaining · {ledger.hours_used} used of {ledger.hours_included}
            </p>
            {(ledger.period_start || ledger.period_end) && (
              <p className="text-xs text-text-muted-v4 font-mono">
                {ledger.period_start ? new Date(ledger.period_start).toLocaleDateString('en-IN') : '—'} →{' '}
                {ledger.period_end ? new Date(ledger.period_end).toLocaleDateString('en-IN') : '—'}
              </p>
            )}
            {(ledger.entries || []).length > 0 ? (
              <ul className="pt-2 space-y-1 text-xs text-text-muted-v4">
                {(ledger.entries || []).map((entry) => (
                  <li key={entry.id}>
                    {entry.hours}h · {entry.note || 'Hours recorded'} · {entry.created_at ? new Date(entry.created_at).toLocaleString('en-IN') : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted-v4">No burn history is stored for this period yet.</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
