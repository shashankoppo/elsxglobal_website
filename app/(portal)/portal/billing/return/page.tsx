'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { PayOrderButton } from '@/components/portal/PayOrderButton';
import {
  checkoutReturnCopy,
  parseCheckoutReturnQuery,
  resolveCheckoutReturnStatus,
  rowReturnStatus,
} from '@/lib/billing/checkoutReturn';
import { formatInr, invoiceRupees, storedRupees } from '@/lib/billing/customerLedger';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';

function PaymentReturnContent() {
  const searchParams = useSearchParams();
  const query = useMemo(() => parseCheckoutReturnQuery(searchParams.toString()), [searchParams]);
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const [polls, setPolls] = useState(0);
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const order = useMemo(() => {
    if (!snapshot) return null;
    if (query.orderId) return snapshot.orders.find((row) => String(row.id) === query.orderId) || null;
    if (query.invoiceId) {
      const invoice = snapshot.invoices.find((row) => String(row.id) === query.invoiceId);
      if (invoice?.order_id) return snapshot.orders.find((row) => String(row.id) === String(invoice.order_id)) || null;
    }
    return null;
  }, [snapshot, query]);

  const invoice = useMemo(() => {
    if (!snapshot) return null;
    if (query.invoiceId) return snapshot.invoices.find((row) => String(row.id) === query.invoiceId) || null;
    if (query.orderId) return snapshot.invoices.find((row) => String(row.order_id || '') === query.orderId) || null;
    return null;
  }, [snapshot, query]);

  const found = Boolean(order || invoice || (!query.orderId && !query.invoiceId));
  const resolution = loading
    ? 'loading'
    : resolveCheckoutReturnStatus({
        query,
        orderStatus: rowReturnStatus(order),
        invoiceStatus: rowReturnStatus(invoice),
        found: error ? false : found,
      });
  const copy = checkoutReturnCopy(error && !unauthorized ? 'unknown' : resolution);

  useEffect(() => {
    if (loading || error) return;
    if (resolution !== 'pending' && resolution !== 'loading') return;
    if (polls >= 8) return;
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1);
      void reload();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [loading, error, resolution, polls, reload]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Payment return"
        description="Razorpay and checkout return here. Paid status is read from stored order and invoice rows."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Payment return' }]}
        actions={
          <ConsoleBtn onClick={() => void reload()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={razorpayReady}
        provider="Razorpay"
        detail="This desk never treats a query string as proof of payment. Verify and the webhook write the stored status."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      {query.kind === 'none' && !query.orderId && !query.invoiceId ? (
        <ConsoleEmpty
          title="No payment return on this visit"
          hint="After Razorpay checkout or a payment link, this page shows paid, pending, failed, or cancelled from stored rows."
          action={
            <Link href="/portal/billing" className="text-sm text-signal underline">
              Open billing
            </Link>
          }
        />
      ) : null}

      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Payment return could not be confirmed'}
          hint={error}
          action={<ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>}
        />
      ) : null}

      {!error && (query.kind !== 'none' || query.orderId || query.invoiceId) ? (
        <>
          <section className="rounded border border-hairline p-4 space-y-2">
            <h2 className="text-lg font-semibold">{copy.title}</h2>
            <p className="text-sm text-text-secondary-v4">{copy.detail}</p>
            {loading || resolution === 'pending' ? (
              <p className="text-xs text-text-muted-v4 inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {resolution === 'pending' ? 'Waiting for the stored payment status…' : 'Loading stored billing rows…'}
              </p>
            ) : null}
          </section>
          <div className="grid gap-2 sm:grid-cols-3">
            <HonestMeter label="Return" value={query.rawStatus || query.kind} />
            <HonestMeter label="Order status" value={rowReturnStatus(order)} unavailable={query.orderId ? 'Not stored' : 'No order id'} />
            <HonestMeter label="Invoice status" value={rowReturnStatus(invoice)} unavailable={invoice ? 'Not stored' : 'No invoice yet'} />
          </div>
          {order ? (
            <section className="rounded border border-hairline p-4 space-y-2 text-sm">
              <p className="font-medium">{typeof order.plan_name === 'string' ? order.plan_name : 'Order'}</p>
              <p className="text-text-secondary-v4">
                {storedRupees(order.total) == null ? 'Amount not stored' : formatInr(storedRupees(order.total) as number)}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href={`/portal/billing/orders/${String(order.id)}`} className="text-signal underline">
                  Open order
                </Link>
                {resolution === 'failed' || resolution === 'cancelled' || resolution === 'pending' ? (
                  <PayOrderButton orderId={String(order.id)} />
                ) : null}
              </div>
            </section>
          ) : null}
          {invoice ? (
            <section className="rounded border border-hairline p-4 space-y-2 text-sm">
              <p className="font-medium">{String(invoice.invoice_number || invoice.id)}</p>
              <p className="text-text-secondary-v4">
                {invoiceRupees(invoice) == null ? 'Amount not stored' : formatInr(invoiceRupees(invoice) as number)}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href={`/portal/invoice/${String(invoice.id)}`} className="text-signal underline">
                  Open invoice
                </Link>
                {resolution === 'failed' || resolution === 'cancelled' || resolution === 'pending' ? (
                  <PayInvoiceButton invoiceId={String(invoice.id)} />
                ) : null}
              </div>
            </section>
          ) : null}
          {resolution === 'missing' ? (
            <ConsoleEmpty title="Billing record not found" hint={copy.detail} />
          ) : null}
          <p className="text-xs text-text-muted-v4">
            <Link href="/portal/billing" className="text-signal underline">
              Billing overview
            </Link>
            {' · '}
            <Link href="/portal/invoice" className="text-signal underline">
              Invoices
            </Link>
          </p>
        </>
      ) : null}
    </div>
  );
}

export default function BillingPaymentReturnPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading payment return…
        </p>
      }
    >
      <PaymentReturnContent />
    </Suspense>
  );
}
