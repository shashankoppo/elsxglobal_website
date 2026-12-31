'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CustomerLedger } from '@/components/portal/CustomerLedger';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { invoiceRupees, isUnpaidStatus, rowStatus } from '@/lib/billing/customerLedger';

const DESK_WORKFLOW_ID = 'billing';

type InvoiceRow = Record<string, unknown>;

export default function BillingPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [orders, setOrders] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/portal/purchases', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInvoices([]);
        setOrders([]);
        setError(typeof json.error === 'string' ? json.error : 'Billing records could not be loaded.');
        return;
      }
      setError('');
      setInvoices(Array.isArray(json.invoices) ? json.invoices : []);
      setOrders(Array.isArray(json.orders) ? json.orders : []);
    } catch {
      setInvoices([]);
      setOrders([]);
      setError('Billing records could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unpaidInvoices = invoices.filter((row) => isUnpaidStatus(rowStatus(row)));
  const gstKnown = invoices.filter((row) => presentInvoiceTax(row).taxKnown).length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-signal">Account billing</p>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="mt-1 text-sm text-text-secondary-v4">Invoices, unpaid balances, and stored orders for this account.</p>
      </div>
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
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <p className="text-xs text-text-muted-v4">
        <Link href="/portal/invoice" className="text-signal">Invoices</Link>
        {' · '}
        <Link href="/portal/quotes" className="text-signal">Quotes</Link>
        {' · '}
        <Link href="/portal/credit-notes" className="text-signal">Credit notes</Link>
        {' · '}
        <Link href="/portal/usage" className="text-signal">Usage</Link>
        {' · '}
        <Link href="/portal/retainers" className="text-signal">Retainers</Link>
        {' · '}
        <Link href="/portal/licenses" className="text-signal">Licenses</Link>
      </p>
      {!loading && unpaidInvoices.length > 0 ? (
        <section className="rounded border border-hairline p-3 space-y-2">
          <h2 className="text-sm font-semibold">GST on unpaid invoices</h2>
          {unpaidInvoices.slice(0, 8).map((invoice) => {
            const tax = presentInvoiceTax(invoice);
            const amount = invoiceRupees(invoice);
            return (
              <p key={String(invoice.id)} className="text-xs text-text-secondary-v4">
                {String(invoice.invoice_number || invoice.id).slice(0, 24)}
                {' · '}
                {amount == null ? 'Amount not stored' : `₹${amount.toLocaleString('en-IN')}`}
                {' · '}
                {tax.taxKnown && tax.taxAmount != null
                  ? `${tax.taxLineLabel}: ₹${tax.taxAmount.toLocaleString('en-IN')}`
                  : 'Tax unavailable'}
                {tax.gstin ? ` · GSTIN ${tax.gstin}` : ''}
              </p>
            );
          })}
        </section>
      ) : null}
      <CustomerLedger />
    </div>
  );
}
