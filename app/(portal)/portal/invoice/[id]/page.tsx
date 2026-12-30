'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { Logo } from '@/components/ui/logo';
import { Download, ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'usage';

export default function InvoicePage() {
  const params = useParams();
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  useEffect(() => {
    const fetchInvoice = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      const res = await fetch(`/api/portal/invoices/${encodeURIComponent(String(params.id || ''))}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.invoice) {
        setInvoice(null);
        setLoadError(typeof json.error === 'string' ? json.error : 'Invoice could not be loaded');
      } else {
        setInvoice(json.invoice);
        setLoadError('');
      }
      setLoading(false);
    };

    fetchInvoice();
  }, [params.id]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) return <div className="flex items-center justify-center min-h-screen">Loading...</div>;

  if (!invoice) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 px-4">
      <h1 className="text-2xl font-bold mb-4">Invoice could not be loaded</h1>
      <p className="text-sm text-gray-500">{loadError || 'Invoice could not be loaded'}</p>
      <HonestMeter label="Invoice" value={null} />
      <Link href="/portal/dashboard" className="text-primary hover:underline">Return to Dashboard</Link>
    </div>
  );

  const issueDate = new Date(invoice.created_at).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const invoiceNumber = invoice.invoice_number || `INV-${invoice.id.split('-')[0].toUpperCase()}`;
  const order = invoice.hosting_orders || {};
  const currency = invoice.currency || order.currency || 'INR';
  const symbol = currency === 'INR' ? '₹' : '$';

  const subtotal = order.subtotal != null && order.subtotal !== ''
    ? Number(order.subtotal)
    : invoice.amount != null && invoice.amount !== ''
      ? Number(invoice.amount)
      : null;
  const discountAmount = order.discount_amount != null && order.discount_amount !== '' ? Number(order.discount_amount) : null;
  const taxPresentation = presentInvoiceTax(invoice, order);
  const taxAmount = taxPresentation.taxKnown ? taxPresentation.taxAmount : null;
  const totalAmount = invoice.total != null && invoice.total !== ''
    ? Number(invoice.total)
    : order.total != null && order.total !== ''
      ? Number(order.total)
      : null;
  const status = (invoice.status || 'unknown').toUpperCase();
  const walletAppliedPaise = Math.max(0, Math.round(Number(invoice.wallet_applied_paise || 0)));
  const amountDue = totalAmount == null || !Number.isFinite(totalAmount)
    ? null
    : Math.max(0, totalAmount - walletAppliedPaise / 100);

  let orderNotes: any = {};
  try {
    if (order.notes) {
      orderNotes = typeof order.notes === 'string' ? JSON.parse(order.notes) : order.notes;
    }
  } catch {}

  return (
    <div className="min-h-screen bg-white text-black py-8 px-4 sm:px-8">
      <div className="max-w-4xl mx-auto mb-4 space-y-2 print:hidden">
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
            label={presentInvoiceTax(invoice, invoice.hosting_orders || {}).taxLineLabel}
            value={
              presentInvoiceTax(invoice, invoice.hosting_orders || {}).taxKnown
                ? presentInvoiceTax(invoice, invoice.hosting_orders || {}).taxAmount
                : null
            }
            unavailable="Tax unavailable"
          />
          <HonestMeter label="Status" value={invoice.status || null} />
        </div>
      </div>

      {/* Non-printable controls */}
      <div className="max-w-4xl mx-auto mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 print:hidden">
        <Link href="/portal/billing" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-black">
          <ArrowLeft className="h-4 w-4" /> Back to Billing
        </Link>
        <div className="flex gap-4">
          {invoice.pdf_url ? (
            <a href={invoice.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-800 rounded-lg text-sm font-medium hover:bg-gray-200">
              <Download className="h-4 w-4" /> Download Official Receipt
            </a>
          ) : (
            <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-800 rounded-lg text-sm font-medium hover:bg-gray-200">
              <Download className="h-4 w-4" /> Download Official Receipt
            </button>
          )}
          {!['paid', 'void', 'cancelled', 'refunded'].includes(String(invoice.status || '').toLowerCase()) ? (
            <PayInvoiceButton
              invoiceId={String(invoice.id)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700"
            />
          ) : null}
          <button onClick={handlePrint} className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Printable Invoice Area */}
      <div className="max-w-4xl mx-auto border border-gray-200 p-8 sm:p-12 bg-white shadow-sm print:shadow-none print:border-none print:p-0">
        {/* Header */}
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
              <p className="text-sm text-gray-500 mt-0.5">Due: {new Date(invoice.due_date).toLocaleDateString('en-IN')}</p>
            ) : null}
            {invoice.transaction_id && (
              <p className="text-xs text-gray-500 mt-0.5 font-mono">Txn: {invoice.transaction_id}</p>
            )}
            <div className={`mt-4 inline-block px-3 py-1 text-xs font-bold rounded-sm border ${status === 'PAID' ? 'text-green-600 border-green-600' : status === 'REFUNDED' ? 'text-purple-600 border-purple-600' : 'text-amber-600 border-amber-600'}`}>
              {status}
            </div>
          </div>
        </div>

        {/* Bill To */}
        <div className="mb-12">
          <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Billed To</h3>
          <p className="font-medium text-lg">{order.user_email || orderNotes.user_email || 'Customer'}</p>
          <p className="text-gray-500 text-sm">Customer ID: {invoice.user_id ? invoice.user_id.split('-')[0].toUpperCase() : 'Unknown'}</p>
          {order.server_location && (
            <p className="text-gray-500 text-xs mt-1 uppercase">Region: {order.server_location}</p>
          )}
          {taxPresentation.billingCountry && (
            <p className="text-gray-500 text-xs mt-1">Billing country: {taxPresentation.billingCountry}</p>
          )}
          {taxPresentation.gstin && (
            <p className="text-gray-500 text-xs mt-1">GSTIN: {taxPresentation.gstin}</p>
          )}
        </div>

        {/* Line Items */}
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
                  <p className="font-medium">{order.plan_name || 'Plan name not stored'}</p>
                  {order.domain && <p className="text-gray-500 text-xs mt-1">Domain: {order.domain}</p>}
                  {orderNotes.custom_vcpu && (
                    <p className="text-gray-500 text-xs mt-0.5">
                      Specs: {orderNotes.custom_vcpu} vCPU · {orderNotes.custom_ram} GB RAM · {orderNotes.custom_storage} GB NVMe
                    </p>
                  )}
                  {order.billing_cycle === 'pay_as_you_go' && orderNotes.hourly_rate && (
                    <p className="text-gray-500 text-xs mt-0.5">Prepaid 30-day term. Display rate ₹{orderNotes.hourly_rate}/hr is monthly price ÷ hours. Unused hours are not credited.</p>
                  )}
                </td>
                <td className="py-4 text-right capitalize">{(order.billing_cycle || 'monthly').replace(/_/g, ' ')}</td>
                <td className="py-4 text-right font-mono">{subtotal == null || !Number.isFinite(subtotal) ? 'Not stored' : `${symbol}${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end mb-16">
          <div className="w-72">
            {subtotal != null && Number.isFinite(subtotal) && (
              <div className="flex justify-between py-2 text-sm text-gray-500">
                <span>Subtotal</span>
                <span className="font-mono">{symbol}{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
            {discountAmount != null && discountAmount > 0 && (
              <div className="flex justify-between py-2 text-sm text-green-600">
                <span>Discount / Credits</span>
                <span className="font-mono">- {symbol}{discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
            <div className="flex justify-between py-2 text-sm text-gray-500">
              <span>{taxPresentation.taxLineLabel}</span>
              <span className="font-mono">
                {taxAmount == null || !Number.isFinite(taxAmount)
                  ? 'Tax unavailable'
                  : `${symbol}${taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </span>
            </div>
            {taxPresentation.invoiceNote && (
              <p className="py-2 text-xs text-gray-400">{taxPresentation.invoiceNote}</p>
            )}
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
                  {symbol}{(walletAppliedPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : null}
            {amountDue != null && !['PAID', 'VOID', 'CANCELLED', 'REFUNDED'].includes(status) ? (
              <div className="flex justify-between py-2 text-sm font-semibold">
                <span>Amount due</span>
                <span className="font-mono">
                  {symbol}{amountDue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 pt-8 text-center text-sm text-gray-400">
          <p>Thank you for choosing VaultHost by ELSxGlobal.</p>
          <p>For billing or technical support, open a ticket in your Client Portal.</p>
        </div>
      </div>
    </div>
  );
}
