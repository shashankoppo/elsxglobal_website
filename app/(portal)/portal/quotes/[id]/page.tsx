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
import { formatPaiseAsInr, formatWhen } from '@/lib/billing/customerLedger';
import { billingApiError, fetchBillingJson, unwrapBillingPayload } from '@/lib/billing/billingDeskClient';

const DESK_WORKFLOW_ID = 'billing';

type QuoteLine = {
  id: string;
  description?: string;
  quantity?: number;
  amount_paise?: number;
};

type Quote = {
  id: string;
  quote_number?: string;
  status?: string;
  plan_id?: string | null;
  billing_cycle?: string;
  tax_paise?: number | null;
  total_paise?: number;
  valid_until?: string | null;
  notes?: string | null;
  checkout_order_id?: string | null;
  created_at?: string | null;
  lines?: QuoteLine[];
};

export default function QuoteDetailPage() {
  const params = useParams();
  const quoteId = String(params.id || '');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    setMissing(false);
    try {
      const { ok, json } = await fetchBillingJson('/api/portal/quotes');
      if (!ok) {
        setQuote(null);
        setError(billingApiError(json, 'Quote could not be loaded.'));
        return;
      }
      const data = unwrapBillingPayload<{ quotes?: Quote[] }>(json);
      const match = (Array.isArray(data.quotes) ? data.quotes : []).find((row) => row.id === quoteId) || null;
      setError('');
      setQuote(match);
      setMissing(!match);
    } catch {
      setQuote(null);
      setError('Quote could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [quoteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const canPay = Boolean(quote && String(quote.status || '') === 'sent' && !quote.checkout_order_id);

  return (
    <div className="space-y-4">
      <BillingDeskTabs />
      <ConsolePageHeader
        title={quote?.quote_number || 'Quote'}
        description="Staff quotes sent to this account. Checkout locks the quoted plan and total."
        breadcrumbs={[
          { href: '/portal/billing', label: 'Billing' },
          { href: '/portal/quotes', label: 'Quotes' },
          { label: quote?.quote_number || quoteId.slice(0, 8) || 'Quote' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={razorpayReady}
        provider="Razorpay"
        detail="A sent quote opens checkout. Payment uses Razorpay after the quote is accepted into an order."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading quote…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty title="Quote could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && missing ? (
        <ConsoleEmpty
          title="Quote not found"
          hint="No quote with this id is stored for the signed-in account."
          action={
            <Link href="/portal/quotes" className="text-sm text-signal underline">
              Back to quotes
            </Link>
          }
        />
      ) : null}
      {!loading && !error && quote ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <HonestMeter label="Status" value={quote.status || null} />
            <HonestMeter label="Total" value={formatPaiseAsInr(quote.total_paise)} unavailable="Amount not stored" />
            <HonestMeter label="GST" value={quote.tax_paise == null ? null : formatPaiseAsInr(quote.tax_paise)} unavailable="Tax not stored" />
            <HonestMeter label="Cycle" value={quote.billing_cycle || null} />
          </div>
          <section className="rounded border border-hairline p-4 space-y-2 text-sm">
            {quote.plan_id ? <p>Plan {quote.plan_id}</p> : <p>Plan not stored</p>}
            {quote.valid_until ? <p>Valid until {formatWhen(quote.valid_until)}</p> : <p>No expiry stored</p>}
            {quote.created_at ? <p>Created {formatWhen(quote.created_at)}</p> : null}
            {quote.notes ? <p className="whitespace-pre-wrap text-text-secondary-v4">{quote.notes}</p> : null}
            {(quote.lines || []).length === 0 ? (
              <p className="text-text-muted-v4">No quote lines stored.</p>
            ) : (
              <ul className="space-y-1">
                {(quote.lines || []).map((line) => (
                  <li key={line.id}>
                    {line.description || 'Line'} · {line.quantity || 1} · {formatPaiseAsInr(line.amount_paise) || '—'}
                  </li>
                ))}
              </ul>
            )}
            {canPay ? (
              <Link href={`/vaulthost/checkout?quote=${encodeURIComponent(quote.id)}`} className="inline-flex text-sm text-signal hover:underline">
                Pay this quote
              </Link>
            ) : quote.checkout_order_id ? (
              <Link href={`/portal/billing/orders/${quote.checkout_order_id}`} className="inline-flex text-sm text-signal hover:underline">
                Open checkout order
              </Link>
            ) : (
              <p className="text-text-muted-v4">This quote is not payable from the portal.</p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
