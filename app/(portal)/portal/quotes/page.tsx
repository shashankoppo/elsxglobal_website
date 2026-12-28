'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { formatPaiseAsInr } from '@/lib/billing/customerLedger';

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

  return (
    <div className="console-page space-y-4">
      <ConsolePageHeader
        title="Quotes"
        description="Staff quotes sent to this account. Checkout locks the quoted plan and total when you open a sent quote."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Quotes' }]}
        actions={<ConsoleBtn onClick={() => void load()}>Refresh</ConsoleBtn>}
      />
      {loading ? <p className="text-sm text-text-muted-v4">Loading quotes…</p> : null}
      {error ? (
        <ConsoleEmpty title="Quotes could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {!loading && !error && quotes.length === 0 ? (
        <ConsoleEmpty title="No quotes yet" hint="When staff send a quote to this account, it appears here with a checkout link." />
      ) : null}
      {!loading && !error && quotes.length > 0 ? (
        <ul className="space-y-3">
          {quotes.map((quote) => {
            const payable = String(quote.status || '') === 'sent' && !quote.checkout_order_id;
            return (
              <li key={quote.id} className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-text-primary-v4">{quote.quote_number || quote.id.slice(0, 8)}</p>
                    <p className="text-xs text-text-muted-v4 uppercase">{quote.status || 'sent'} · {quote.billing_cycle || 'monthly'}</p>
                  </div>
                  <p className="text-sm font-medium">{formatPaiseAsInr(quote.total_paise) || 'Amount not stored'}</p>
                </div>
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
                {payable ? (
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
