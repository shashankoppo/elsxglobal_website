'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';
import { formatInr, formatWhen, storedRupees } from '@/lib/billing/customerLedger';
import { billingApiError, fetchBillingJson } from '@/lib/billing/billingDeskClient';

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

export default function CreditNoteDetailPage() {
  const params = useParams();
  const noteId = String(params.id || '');
  const [note, setNote] = useState<Note | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setMissing(false);
    try {
      const { ok, json } = await fetchBillingJson('/api/portal/credit-notes');
      if (!ok) {
        setNote(null);
        setError(billingApiError(json, 'Credit note could not be loaded.'));
        return;
      }
      const body = json as { creditNotes?: Note[] };
      const match = (Array.isArray(body.creditNotes) ? body.creditNotes : []).find((row) => row.id === noteId) || null;
      setError('');
      setNote(match);
      setMissing(!match);
    } catch {
      setNote(null);
      setError('Credit note could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const amount = note ? storedRupees(note.amount) : null;

  return (
    <div className="space-y-4">
      <BillingDeskTabs />
      <ConsolePageHeader
        title="Credit note"
        description="A credit note records a refund against this account. It does not move money by itself."
        breadcrumbs={[
          { href: '/portal/billing', label: 'Billing' },
          { href: '/portal/credit-notes', label: 'Credit notes' },
          { label: noteId.slice(0, 8) || 'Credit note' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={!error}
        provider="Credit notes"
        detail="Download opens the stored statement. Empty stays empty when this id is not on the account."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading credit note…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty title="Credit note could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && missing ? (
        <ConsoleEmpty
          title="Credit note not found"
          hint="No credit note with this id is stored for the signed-in account."
          action={
            <Link href="/portal/credit-notes" className="text-sm text-signal underline">
              Back to credit notes
            </Link>
          }
        />
      ) : null}
      {!loading && !error && note ? (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <HonestMeter label="Amount" value={amount == null ? null : formatInr(amount)} unavailable="Amount not stored" />
            <HonestMeter label="Issued" value={formatWhen(note.created_at)} />
            <HonestMeter label="Refund reference" value={note.refund_reference || null} unavailable="Not stored" />
          </div>
          <section className="rounded border border-hairline p-4 space-y-2 text-sm">
            <p>{note.reason || 'Reason not stored'}</p>
            <p className="text-text-secondary-v4">Credit note {note.id}</p>
            {note.order_id ? (
              <p>
                <Link href={`/portal/billing/orders/${note.order_id}`} className="text-signal underline">
                  Open order
                </Link>
              </p>
            ) : (
              <p className="text-text-muted-v4">No order id stored</p>
            )}
            {note.invoice_id ? (
              <p>
                <Link href={`/portal/invoice/${note.invoice_id}`} className="text-signal underline">
                  Open linked invoice
                </Link>
              </p>
            ) : (
              <p className="text-text-muted-v4">No invoice linked</p>
            )}
            <a href={`/api/portal/credit-notes/${note.id}`} className="text-signal underline" target="_blank" rel="noreferrer">
              Print / download statement
            </a>
          </section>
        </>
      ) : null}
    </div>
  );
}
