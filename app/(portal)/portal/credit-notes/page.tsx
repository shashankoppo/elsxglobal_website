'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { formatInr } from '@/lib/billing/customerLedger';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';
import { Loader2 } from 'lucide-react';

const DESK_WORKFLOW_ID = 'billing';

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
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/portal/credit-notes', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Credit notes could not be loaded.');
      setError('');
      setNotes(Array.isArray(json.creditNotes) ? json.creditNotes : []);
    } catch (e: unknown) {
      setNotes([]);
      setError(e instanceof Error ? e.message : 'Credit notes could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((note) =>
      [note.reason, note.refund_reference, note.invoice_id, note.order_id].some((value) =>
        String(value || '').toLowerCase().includes(q),
      ),
    );
  }, [notes, search]);

  const total = notes.reduce((sum, note) => sum + (Number.isFinite(Number(note.amount)) ? Number(note.amount) : 0), 0);

  return (
    <div className="space-y-4">
      <BillingDeskTabs />
      <ConsolePageHeader
        title="Credit notes"
        description="Refund credit notes for this account. Amounts are stored invoice currency units from the refunded order. Empty is honest."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Credit notes' }]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={!error}
        provider="Credit notes"
        detail="A credit note is recorded after a refund. It does not move money by itself."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Credit notes" value={loading || error ? null : notes.length} />
        <HonestMeter label="Stored total" value={loading || error ? null : formatInr(total)} />
        <HonestMeter label="Linked invoices" value={loading || error ? null : notes.filter((note) => note.invoice_id).length} />
      </div>
      <p className="text-xs">
        <Link href="/portal/invoice" className="text-signal underline">Invoices</Link>
        {' · '}
        <Link href="/portal/retainers" className="text-signal underline">Retainer hours</Link>
      </p>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter reason, invoice, or refund" />
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading credit notes…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty title="Credit notes could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <ConsoleEmpty title="No credit notes on this account" hint="Empty stays empty until a refund writes a credit note." />
      ) : null}
      {!loading && !error && filtered.length > 0 ? (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Amount</th>
                <th>Reason</th>
                <th>Credit note</th>
                <th>Invoice</th>
                <th>PDF</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((note) => (
                <tr key={note.id}>
                  <td className="whitespace-nowrap">{new Date(note.created_at).toLocaleDateString('en-IN')}</td>
                  <td>{Number.isFinite(Number(note.amount)) ? formatInr(Number(note.amount)) : 'Amount not stored'}</td>
                  <td>{note.reason || '—'}</td>
                  <td>
                    <Link href={`/portal/credit-notes/${note.id}`} className="row-link">
                      {note.id.slice(0, 8)}
                    </Link>
                  </td>
                  <td>
                    {note.invoice_id ? (
                      <Link href={`/portal/invoice/${note.invoice_id}`} className="row-link">
                        {note.invoice_id.slice(0, 8)}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <a href={`/api/portal/credit-notes/${note.id}`} className="text-signal underline text-xs">
                      Download
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
