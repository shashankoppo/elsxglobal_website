'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { formatPaiseAsInr } from '@/lib/billing/customerLedger';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';
import { Loader2 } from 'lucide-react';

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
  lines?: QuoteLine[];
};

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export default function PortalQuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/portal/quotes');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setQuotes([]);
        setError(apiError(json, 'Quotes could not be loaded.'));
        return;
      }
      const data = json.data || json;
      setQuotes(Array.isArray(data.quotes) ? data.quotes : []);
    } catch {
      setQuotes([]);
      setError('Quotes could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter((quote) =>
      [quote.quote_number, quote.status, quote.plan_id, quote.notes].some((value) =>
        String(value || '').toLowerCase().includes(q),
      ),
    );
  }, [quotes, search]);

  const payable = quotes.filter((quote) => String(quote.status || '') === 'sent' && !quote.checkout_order_id).length;
  const gstKnown = quotes.filter((quote) => quote.tax_paise != null).length;

  return (
    <div className="console-page space-y-4">
      <BillingDeskTabs />
      <ConsolePageHeader
        title="Quotes"
        description="Staff quotes sent to this account. Checkout locks the quoted plan and total when you open a sent quote."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: '/portal/billing', label: 'Billing' }, { label: 'Quotes' }]}
        actions={<ConsoleBtn onClick={() => void load()}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={razorpayReady}
        provider="Razorpay"
        detail="A sent quote opens checkout. Payment uses Razorpay after the quote is accepted into an order."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Quotes" value={loading || error ? null : quotes.length} />
        <HonestMeter label="Payable" value={loading || error ? null : payable} />
        <HonestMeter label="GST stored" value={loading || error ? null : gstKnown} />
        <HonestMeter label="Converted" value={loading || error ? null : quotes.filter((quote) => quote.status === 'converted').length} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter quotes" />
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading quotes…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty title="Quotes could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <ConsoleEmpty title="No quotes yet" hint="When staff send a quote to this account, it appears here with a checkout link." />
      ) : null}
      {!loading && !error && filtered.length > 0 ? (
        <ul className="space-y-3">
          {filtered.map((quote) => {
            const canPay = String(quote.status || '') === 'sent' && !quote.checkout_order_id;
            return (
              <li key={quote.id} className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/portal/quotes/${quote.id}`} className="font-semibold text-text-primary-v4 hover:underline">
                      {quote.quote_number || quote.id.slice(0, 8)}
                    </Link>
                    <p className="text-xs text-text-muted-v4 uppercase">{quote.status || 'sent'} · {quote.billing_cycle || 'monthly'}</p>
                  </div>
                  <p className="text-sm font-medium">{formatPaiseAsInr(quote.total_paise) || 'Amount not stored'}</p>
                </div>
                <p className="text-xs text-text-secondary-v4">
                  {quote.tax_paise == null ? 'Tax not stored' : `GST ${formatPaiseAsInr(quote.tax_paise) || quote.tax_paise}`}
                </p>
                {quote.valid_until ? (
                  <p className="text-xs text-text-secondary-v4">Valid until {new Date(quote.valid_until).toLocaleDateString('en-IN')}</p>
                ) : null}
                {quote.notes ? <p className="text-sm text-text-secondary-v4 whitespace-pre-wrap">{quote.notes}</p> : null}
                {(quote.lines || []).length > 0 ? (
                  <ul className="text-xs text-text-secondary-v4 space-y-1">
                    {(quote.lines || []).map((line) => (
                      <li key={line.id}>
                        {line.description || 'Line'} · {line.quantity || 1} · {formatPaiseAsInr(line.amount_paise) || '—'}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {canPay ? (
                  <Link href={`/vaulthost/checkout?quote=${encodeURIComponent(quote.id)}`} className="inline-flex text-sm text-signal hover:underline">
                    Pay this quote
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
