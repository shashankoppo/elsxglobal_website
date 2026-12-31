'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Logo } from '@/components/ui/logo';
import { Download, ArrowLeft, Printer, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { billingApiError, fetchBillingJson } from '@/lib/billing/billingDeskClient';
import { invoiceAmountDueRupees, isUnpaidStatus, rowStatus } from '@/lib/billing/customerLedger';

const DESK_WORKFLOW_ID = 'billing';

type OrderRow = {
  subtotal?: unknown;
  discount_amount?: unknown;
  total?: unknown;
  currency?: unknown;
  user_email?: unknown;
  server_location?: unknown;
  plan_name?: unknown;
  domain?: unknown;
  billing_cycle?: unknown;
  notes?: unknown;
};
type InvoiceRow = {
  id?: unknown;
  invoice_number?: unknown;
  created_at?: unknown;
  due_date?: unknown;
  transaction_id?: unknown;
  user_id?: unknown;
  amount?: unknown;
  total?: unknown;
  currency?: unknown;
  status?: unknown;
  payment_status?: unknown;
  wallet_applied_paise?: unknown;
  pdf_url?: unknown;
  hosting_orders?: OrderRow | null;
};

export default function InvoicePage() {
  const params = useParams();
  const invoiceId = String(params.id || '');
  const [invoice, setInvoice] = useState<InvoiceRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, status, json } = await fetchBillingJson(`/api/portal/invoices/${encodeURIComponent(invoiceId)}`);
      const body = json as { invoice?: InvoiceRow };
      if (status === 401) {
        setInvoice(null);
        setLoadError('Sign in to open this invoice.');
        return;
      }
      if (!ok || !body.invoice) {
        setInvoice(null);
        setLoadError(billingApiError(json, status === 404 ? 'Invoice not found' : 'Invoice could not be loaded'));
        return;
      }
      setInvoice(body.invoice);
      setLoadError('');
    } catch {
      setInvoice(null);
      setLoadError('Invoice could not be loaded');
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="print:hidden">
          <BillingDeskTabs />
        </div>
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading invoice…
        </p>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="space-y-4">
        <div className="print:hidden">
          <BillingDeskTabs />
        </div>
        <ConsoleEmpty
          title="Invoice could not be loaded"
          hint={loadError || 'Invoice could not be loaded'}
          action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>}
        />
        <HonestMeter label="Invoice" value={null} />
        <Link href="/portal/invoice" className="text-sm text-signal underline">
          Back to invoices
        </Link>
      </div>
    );
  }

  const created = typeof invoice.created_at === 'string' ? invoice.created_at : '';
  const issueDate = created
    ? new Date(created).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
    : 'Date not stored';
  const invoiceNumber =
    typeof invoice.invoice_number === 'string' && invoice.invoice_number
      ? invoice.invoice_number
      : `INV-${String(invoice.id || '').split('-')[0].toUpperCase()}`;
  const order = (invoice.hosting_orders || {}) as OrderRow;
  const currency = String(invoice.currency || order.currency || 'INR');
  const symbol = currency === 'INR' ? '₹' : '$';

  const subtotal =
    order.subtotal != null && order.subtotal !== ''
      ? Number(order.subtotal)
      : invoice.amount != null && invoice.amount !== ''
        ? Number(invoice.amount)
        : null;
  const discountAmount = order.discount_amount != null && order.discount_amount !== '' ? Number(order.discount_amount) : null;
  const taxPresentation = presentInvoiceTax(invoice, order);
  const taxAmount = taxPresentation.taxKnown ? taxPresentation.taxAmount : null;
  const totalAmount =
    invoice.total != null && invoice.total !== ''
      ? Number(invoice.total)
      : order.total != null && order.total !== ''
        ? Number(order.total)
        : null;
  const status = rowStatus(invoice).toUpperCase();
  const walletAppliedPaise = Math.max(0, Math.round(Number(invoice.wallet_applied_paise || 0)));
  const amountDue = invoiceAmountDueRupees(invoice);

  let orderNotes: Record<string, unknown> = {};
  if (order.notes && typeof order.notes === 'object') {
    orderNotes = order.notes as Record<string, unknown>;
  }

  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-4">
        <BillingDeskTabs />
        <ProviderStatusBanner
          connected={razorpayReady}
          provider="Razorpay"
          detail="Unpaid invoices collect from the wallet first, then a Razorpay payment link."
        />
        <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
        <div className="grid gap-2 sm:grid-cols-3">
          <HonestMeter
            label="Total"
            value={
              invoice.total != null && invoice.total !== ''
                ? String(invoice.total)
                : invoice.amount != null && invoice.amount !== ''
                  ? String(invoice.amount)
                  : null
            }
          />
          <HonestMeter
            label={taxPresentation.taxLineLabel}
            value={taxPresentation.taxKnown ? taxPresentation.taxAmount : null}
            unavailable="Tax unavailable"
          />
          <HonestMeter label="Status" value={invoice.status ? String(invoice.status) : null} />
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <Link href="/portal/invoice" className="inline-flex items-center gap-2 text-sm text-text-secondary-v4 hover:text-text-primary-v4">
            <ArrowLeft className="h-4 w-4" /> Back to invoices
          </Link>
          <div className="flex flex-wrap gap-3">
            <ConsoleBtn onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            {invoice.pdf_url ? (
              <a
                href={String(invoice.pdf_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded border border-hairline text-sm"
              >
                <Download className="h-4 w-4" /> Download receipt
              </a>
            ) : (
              <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 px-3 py-2 rounded border border-hairline text-sm">
                <Download className="h-4 w-4" /> Download receipt
              </button>
            )}
            {isUnpaidStatus(rowStatus(invoice)) ? <PayInvoiceButton invoiceId={String(invoice.id)} /> : null}
            <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 px-3 py-2 rounded bg-signal text-ink text-sm">
              <Printer className="h-4 w-4" /> Print / Save as PDF
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto border border-gray-200 p-8 sm:p-12 bg-white text-black shadow-sm print:shadow-none print:border-none print:p-0">
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-gray-200 pb-8 mb-8">
          <div>
            <div className="mb-4">
              <Logo />
            </div>
            <h2 className="text-gray-800 font-semibold text-sm">ELSxGlobal — VaultHost Cloud Infrastructure</h2>
            <p className="text-gray-500 text-sm">Enterprise Data Centers · Mumbai · Pune · Delhi NCR</p>
            <p className="text-gray-500 text-sm">{CONTACT.email.general}</p>
          </div>
          <div className="text-right">
            <h1 className="text-4xl font-light text-gray-300 mb-2 tracking-widest uppercase">Invoice</h1>
            <p className="text-sm font-semibold"># {invoiceNumber}</p>
            <p className="text-sm text-gray-500 mt-1">Date: {issueDate}</p>
            {invoice.due_date ? (
              <p className="text-sm text-gray-500 mt-0.5">Due: {new Date(String(invoice.due_date)).toLocaleDateString('en-IN')}</p>
            ) : null}
            {invoice.transaction_id ? (
              <p className="text-xs text-gray-500 mt-0.5 font-mono">Txn: {String(invoice.transaction_id)}</p>
            ) : null}
            <div
              className={`mt-4 inline-block px-3 py-1 text-xs font-bold rounded-sm border ${
                status === 'PAID' ? 'text-green-600 border-green-600' : status === 'REFUNDED' ? 'text-purple-600 border-purple-600' : 'text-amber-600 border-amber-600'
              }`}
            >
              {status}
            </div>
          </div>
        </div>

        <div className="mb-12">
          <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Billed To</h3>
          <p className="font-medium text-lg">{String(order.user_email || orderNotes.user_email || 'Customer')}</p>
          <p className="text-gray-500 text-sm">
            Customer ID: {invoice.user_id ? String(invoice.user_id).split('-')[0].toUpperCase() : 'Unknown'}
          </p>
          {order.server_location ? <p className="text-gray-500 text-xs mt-1 uppercase">Region: {String(order.server_location)}</p> : null}
          {taxPresentation.billingCountry ? (
            <p className="text-gray-500 text-xs mt-1">Billing country: {taxPresentation.billingCountry}</p>
          ) : null}
          {taxPresentation.gstin ? <p className="text-gray-500 text-xs mt-1">GSTIN: {taxPresentation.gstin}</p> : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[500px] mb-12">
            <thead>
              <tr className="border-b border-gray-200 text-sm text-gray-500 text-left">
                <th className="pb-3 font-semibold">Description</th>
                <th className="pb-3 font-semibold text-right">Term / Cycle</th>
                <th className="pb-3 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              <tr className="border-b border-gray-100">
                <td className="py-4">
                  <p className="font-medium">{String(order.plan_name || 'Plan name not stored')}</p>
                  {order.domain ? <p className="text-gray-500 text-xs mt-1">Domain: {String(order.domain)}</p> : null}
                  {orderNotes.custom_vcpu ? (
                    <p className="text-gray-500 text-xs mt-0.5">
                      Specs: {String(orderNotes.custom_vcpu)} vCPU · {String(orderNotes.custom_ram)} GB RAM · {String(orderNotes.custom_storage)} GB NVMe
                    </p>
                  ) : null}
                  {order.billing_cycle === 'pay_as_you_go' && orderNotes.hourly_rate ? (
                    <p className="text-gray-500 text-xs mt-0.5">
                      Prepaid 30-day term. Display rate ₹{String(orderNotes.hourly_rate)}/hr is monthly price ÷ hours. Unused hours are not credited.
                    </p>
                  ) : null}
                </td>
                <td className="py-4 text-right capitalize">{String(order.billing_cycle || 'monthly').replace(/_/g, ' ')}</td>
                <td className="py-4 text-right font-mono">
                  {subtotal == null || !Number.isFinite(subtotal)
                    ? 'Not stored'
                    : `${symbol}${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-end mb-16">
          <div className="w-72">
            {subtotal != null && Number.isFinite(subtotal) ? (
              <div className="flex justify-between py-2 text-sm text-gray-500">
                <span>Subtotal</span>
                <span className="font-mono">
                  {symbol}
                  {subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : null}
            {discountAmount != null && discountAmount > 0 ? (
              <div className="flex justify-between py-2 text-sm text-green-600">
                <span>Discount / Credits</span>
                <span className="font-mono">
                  - {symbol}
                  {discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between py-2 text-sm text-gray-500">
              <span>{taxPresentation.taxLineLabel}</span>
              <span className="font-mono">
                {taxAmount == null || !Number.isFinite(taxAmount)
                  ? 'Tax unavailable'
                  : `${symbol}${taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </span>
            </div>
            {taxPresentation.invoiceNote ? <p className="py-2 text-xs text-gray-400">{taxPresentation.invoiceNote}</p> : null}
            <div className="flex justify-between py-3 border-t border-gray-200 text-lg font-semibold">
              <span>Total</span>
              <span className="font-mono">
                {totalAmount == null || !Number.isFinite(totalAmount)
                  ? 'Not stored'
                  : `${symbol}${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`}
              </span>
            </div>
            {walletAppliedPaise > 0 ? (
              <div className="flex justify-between py-2 text-sm text-gray-500">
                <span>Wallet applied</span>
                <span className="font-mono">
                  {symbol}
                  {(walletAppliedPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : null}
            {amountDue != null && isUnpaidStatus(rowStatus(invoice)) ? (
              <div className="flex justify-between py-2 text-sm font-semibold">
                <span>Amount due</span>
                <span className="font-mono">
                  {symbol}
                  {amountDue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="border-t border-gray-200 pt-8 text-center text-sm text-gray-400">
          <p>Thank you for choosing VaultHost by ELSxGlobal.</p>
          <p>For billing or technical support, open a ticket in your Client Portal.</p>
        </div>
      </div>
    </div>
  );
}
