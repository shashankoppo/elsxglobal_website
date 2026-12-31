'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayOrderButton } from '@/components/portal/PayOrderButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import {
  formatInr,
  formatWhen,
  invoiceRupees,
  isUnpaidStatus,
  rowStatus,
  statusToneClass,
  storedRupees,
} from '@/lib/billing/customerLedger';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';

export default function BillingOrderDetailPage() {
  const params = useParams();
  const orderId = String(params.id || '');
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const order = useMemo(
    () => (snapshot?.orders || []).find((row) => String(row.id) === orderId) || null,
    [snapshot, orderId],
  );
  const invoices = useMemo(
    () => (snapshot?.invoices || []).filter((row) => String(row.order_id || '') === orderId),
    [snapshot, orderId],
  );
  const notes = useMemo(
    () => (snapshot?.creditNotes || []).filter((row) => String(row.order_id || '') === orderId),
    [snapshot, orderId],
  );

  const status = order ? rowStatus(order) : '';
  const tax = order ? presentInvoiceTax(order) : null;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={order && typeof order.plan_name === 'string' && order.plan_name ? order.plan_name : 'Order'}
        description="Stored order amounts and payment status. A return URL does not change this row."
        breadcrumbs={[
          { href: '/portal/billing', label: 'Billing' },
          { href: '/portal/billing/orders', label: 'Orders' },
          { label: orderId.slice(0, 8) || 'Order' },
        ]}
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
        detail="Unpaid orders reopen Razorpay. Paid status comes from verify or the webhook after signature checks."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading order…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Order could not be loaded'}
          hint={error}
          action={<ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>}
        />
      ) : null}
      {!loading && !error && !order ? (
        <ConsoleEmpty
          title="Order not found"
          hint="No order with this id is stored for the signed-in account."
          action={
            <Link href="/portal/billing/orders" className="text-sm text-signal underline">
              Back to orders
            </Link>
          }
        />
      ) : null}

      {!loading && !error && order ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <HonestMeter label="Status" value={status.replace(/_/g, ' ')} />
            <HonestMeter label="Total" value={storedRupees(order.total) == null ? null : formatInr(storedRupees(order.total) as number)} />
            <HonestMeter
              label={tax?.taxLineLabel || 'Tax'}
              value={tax?.taxKnown && tax.taxAmount != null ? formatInr(tax.taxAmount) : null}
              unavailable="Tax unavailable"
            />
            <HonestMeter label="Cycle" value={typeof order.billing_cycle === 'string' ? order.billing_cycle : null} />
          </div>
          <section className="rounded border border-hairline p-4 space-y-2 text-sm">
            <p>
              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs ${statusToneClass(status)}`}>
                {status.replace(/_/g, ' ')}
              </span>
            </p>
            <p className="text-text-secondary-v4">Order {String(order.id)}</p>
            <p className="text-text-secondary-v4">Created {formatWhen(order.created_at)}</p>
            {order.domain ? <p className="text-text-secondary-v4">Domain {String(order.domain)}</p> : null}
            {order.billing_country ? <p className="text-text-secondary-v4">Billing country {String(order.billing_country)}</p> : null}
            {order.buyer_gstin ? <p className="text-text-secondary-v4">GSTIN {String(order.buyer_gstin)}</p> : null}
            {status === 'payment_failed' ? (
              <p className="text-amber-400">Your last payment attempt failed. The order is still unpaid.</p>
            ) : null}
            {status === 'payment_cancelled' ? (
              <p className="text-amber-400">Your last payment attempt was cancelled. The order is still unpaid.</p>
            ) : null}
            {status === 'pending_verification' ? (
              <p className="text-text-secondary-v4">This order is waiting for staff verification of a manual payment proof.</p>
            ) : null}
            {isUnpaidStatus(status) ? <PayOrderButton orderId={String(order.id)} /> : null}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Invoices</h2>
            {invoices.length === 0 ? (
              <ConsoleEmpty title="No invoice stored for this order" hint="An invoice appears after fulfillment writes one." />
            ) : (
              invoices.map((invoice) => (
                <article key={String(invoice.id)} className="rounded border border-hairline p-3 flex justify-between gap-2 text-sm">
                  <Link href={`/portal/invoice/${String(invoice.id)}`} className="text-signal">
                    {String(invoice.invoice_number || invoice.id).slice(0, 24)}
                  </Link>
                  <span>
                    {rowStatus(invoice)} · {invoiceRupees(invoice) == null ? 'Amount not stored' : formatInr(invoiceRupees(invoice) as number)}
                  </span>
                </article>
              ))
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Credit notes</h2>
            {notes.length === 0 ? (
              <p className="text-sm text-text-muted-v4">No credit notes are stored for this order.</p>
            ) : (
              notes.map((note) => (
                <Link key={String(note.id)} href={`/portal/credit-notes/${String(note.id)}`} className="block text-sm text-signal">
                  Credit note {String(note.id).slice(0, 8)} · {storedRupees(note.amount) == null ? 'Amount not stored' : formatInr(storedRupees(note.amount) as number)}
                </Link>
              ))
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
