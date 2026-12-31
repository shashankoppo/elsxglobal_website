'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { PayOrderButton } from '@/components/portal/PayOrderButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import {
  formatInr,
  formatPaiseAsInr,
  formatWhen,
  invoiceAmountDueRupees,
  invoiceRupees,
  isPaidStatus,
  isUnpaidStatus,
  rowStatus,
  statusToneClass,
  storedRupees,
} from '@/lib/billing/customerLedger';
import { parseCheckoutReturnQuery } from '@/lib/billing/checkoutReturn';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';

export default function BillingPage() {
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  useEffect(() => {
    const query = parseCheckoutReturnQuery(window.location.search);
    if (query.kind !== 'none') {
      const params = new URLSearchParams(window.location.search);
      window.location.replace(`/portal/billing/return?${params.toString()}`);
    }
  }, []);

  const invoices = useMemo(() => snapshot?.invoices || [], [snapshot]);
  const orders = useMemo(() => snapshot?.orders || [], [snapshot]);
  const unpaidInvoices = invoices.filter((row) => isUnpaidStatus(rowStatus(row)));
  const unpaidOrders = orders.filter((row) => isUnpaidStatus(rowStatus(row)));
  const amountDue = unpaidInvoices.reduce((sum, invoice) => sum + (invoiceAmountDueRupees(invoice) || 0), 0);
  const paidTotal = invoices.reduce((sum, invoice) => {
    if (!isPaidStatus(rowStatus(invoice))) return sum;
    return sum + (invoiceRupees(invoice) || 0);
  }, 0);
  const gstKnown = invoices.filter((row) => presentInvoiceTax(row).taxKnown).length;
  const uninvoicedUsage = (snapshot?.usageCharges || [])
    .filter((row) => !row.invoiced)
    .reduce((sum, row) => sum + (row.amount_paise || 0), 0);

  const recentInvoices = useMemo(() => invoices.slice(0, 8), [invoices]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Billing"
        description="Invoices, unpaid balances, wallet, usage charges, and stored orders for this account. Empty stays empty."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Billing' }]}
        actions={
          <ConsoleBtn onClick={() => void reload()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
        }
        metrics={
          snapshot && !loading
            ? [
                { label: 'Amount due', value: formatInr(amountDue), tone: amountDue > 0 ? 'warn' : 'default' },
                { label: 'Unpaid invoices', value: unpaidInvoices.length, tone: unpaidInvoices.length ? 'warn' : 'default' },
                { label: 'Paid invoices', value: formatInr(paidTotal) },
                {
                  label: 'Wallet',
                  value: snapshot.wallet?.balance_paise == null ? 'No wallet row' : formatPaiseAsInr(snapshot.wallet.balance_paise) || '—',
                },
              ]
            : undefined
        }
      />
      <ProviderStatusBanner
        connected={razorpayReady}
        provider="Razorpay"
        detail="Unpaid invoices collect from the wallet first. Any remainder opens a Razorpay payment link. No card is stored."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Invoices" value={loading || error ? null : invoices.length} />
        <HonestMeter label="Unpaid invoices" value={loading || error ? null : unpaidInvoices.length} />
        <HonestMeter label="Orders" value={loading || error ? null : orders.length} />
        <HonestMeter label="GST rows stored" value={loading || error ? null : gstKnown} />
      </div>

      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading billing records…
        </p>
      ) : null}

      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Billing records could not be loaded'}
          hint={error}
          action={
            unauthorized ? (
              <Link href="/portal/login?redirect=/portal/billing" className="text-sm text-signal underline">
                Sign in
              </Link>
            ) : (
              <ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>
            )
          }
        />
      ) : null}

      {!loading && !error && snapshot ? (
        <>
          <section className="rounded border border-hairline p-4 space-y-2">
            <p className="text-sm text-text-muted-v4">Amount due</p>
            <p className="text-2xl font-semibold text-text-primary-v4">{formatInr(amountDue)}</p>
            <p className="text-xs text-text-muted-v4">
              Unpaid invoices collect from the wallet first. Any remainder is paid with a Razorpay link. No card is stored.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Unpaid invoices</h2>
              <Link href="/portal/invoice" className="text-xs text-signal underline">
                All invoices
              </Link>
            </div>
            {unpaidInvoices.length === 0 ? (
              <ConsoleEmpty title="No unpaid invoices" hint="Empty stays empty until an invoice is stored as unpaid." />
            ) : (
              unpaidInvoices.slice(0, 8).map((invoice) => {
                const tax = presentInvoiceTax(invoice);
                const due = invoiceAmountDueRupees(invoice);
                return (
                  <article key={String(invoice.id)} className="rounded border border-hairline p-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <Link href={`/portal/invoice/${String(invoice.id)}`} className="text-sm font-medium text-signal">
                        {String(invoice.invoice_number || invoice.id).slice(0, 32)}
                      </Link>
                      <p className="text-xs text-text-secondary-v4">
                        {due == null ? 'Amount not stored' : `Amount due ${formatInr(due)}`}
                        {' · '}
                        {tax.taxKnown && tax.taxAmount != null
                          ? `${tax.taxLineLabel}: ${formatInr(tax.taxAmount)}`
                          : 'Tax unavailable'}
                      </p>
                    </div>
                    <PayInvoiceButton invoiceId={String(invoice.id)} />
                  </article>
                );
              })
            )}
          </section>

          <section className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Unpaid orders</h2>
              <Link href="/portal/billing/orders" className="text-xs text-signal underline">
                All orders
              </Link>
            </div>
            {unpaidOrders.length === 0 ? (
              <ConsoleEmpty title="No unpaid orders" hint="Checkout creates an order. Empty stays empty until that happens." />
            ) : (
              unpaidOrders.slice(0, 6).map((order) => {
                const status = rowStatus(order);
                return (
                  <article key={String(order.id)} className="rounded border border-hairline p-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <Link href={`/portal/billing/orders/${String(order.id)}`} className="text-sm font-medium text-signal">
                        {typeof order.plan_name === 'string' && order.plan_name ? order.plan_name : 'Plan name not stored'}
                      </Link>
                      <p className="text-xs text-text-secondary-v4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full ${statusToneClass(status)}`}>{status.replace(/_/g, ' ')}</span>
                        {' · '}
                        {storedRupees(order.total) == null ? 'Amount not stored' : formatInr(storedRupees(order.total) as number)}
                      </p>
                    </div>
                    <PayOrderButton orderId={String(order.id)} />
                  </article>
                );
              })
            )}
          </section>

          <section className="grid gap-3 lg:grid-cols-2">
            <div className="rounded border border-hairline p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <h2 className="text-sm font-semibold">Wallet</h2>
                <Link href="/portal/billing/wallet" className="text-xs text-signal underline">
                  Open wallet
                </Link>
              </div>
              {snapshot.wallet ? (
                <p className="text-sm">
                  Balance {formatPaiseAsInr(snapshot.wallet.balance_paise) || 'not stored'} · Lifetime credited{' '}
                  {formatPaiseAsInr(snapshot.wallet.lifetime_credited_paise) || 'not stored'}
                </p>
              ) : (
                <p className="text-sm text-text-muted-v4">No prepaid balance is stored for this account.</p>
              )}
            </div>
            <div className="rounded border border-hairline p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <h2 className="text-sm font-semibold">Usage charges</h2>
                <Link href="/portal/usage" className="text-xs text-signal underline">
                  Open usage
                </Link>
              </div>
              {snapshot.usageUnavailable ? (
                <p className="text-sm text-text-muted-v4">Usage charges could not be loaded.</p>
              ) : snapshot.usageCharges.length === 0 ? (
                <p className="text-sm text-text-muted-v4">No metered usage is recorded for this account.</p>
              ) : (
                <p className="text-sm">
                  {snapshot.usageCharges.length} recent rows · uninvoiced {formatPaiseAsInr(uninvoicedUsage) || '—'}
                </p>
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Recent invoices</h2>
            {recentInvoices.length === 0 ? (
              <ConsoleEmpty title="No invoices stored" hint="Empty stays empty until an order is invoiced." />
            ) : (
              <div className="console-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentInvoices.map((invoice) => (
                      <tr key={String(invoice.id)}>
                        <td>
                          <Link href={`/portal/invoice/${String(invoice.id)}`} className="row-link">
                            {String(invoice.invoice_number || invoice.id).slice(0, 24)}
                          </Link>
                        </td>
                        <td>{rowStatus(invoice)}</td>
                        <td>{invoiceRupees(invoice) == null ? 'Amount not stored' : formatInr(invoiceRupees(invoice) as number)}</td>
                        <td>{formatWhen(invoice.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-xs text-text-muted-v4">
            Credit notes {snapshot.creditNotes.length} · Quotes {snapshot.quotesCount == null ? 'unavailable' : snapshot.quotesCount} ·
            Subscriptions {snapshot.subscriptions.length}
            {' · '}
            <Link href="/portal/retainers" className="text-signal">
              Retainers
            </Link>
            {' · '}
            <Link href="/portal/licenses" className="text-signal">
              Licenses
            </Link>
          </p>
        </>
      ) : null}
    </div>
  );
}
