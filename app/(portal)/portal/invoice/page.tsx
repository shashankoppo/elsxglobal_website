'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { BillingDeskTabs } from '@/app/(portal)/portal/billing/BillingDeskTabs';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import {
  formatInr,
  formatWhen,
  invoiceAmountDueRupees,
  invoiceRupees,
  isPaidStatus,
  isRefundedStatus,
  isUnpaidStatus,
  rowStatus,
} from '@/lib/billing/customerLedger';
import { billingApiError, fetchBillingJson } from '@/lib/billing/billingDeskClient';

const DESK_WORKFLOW_ID = 'billing';

type InvoiceRow = Record<string, unknown>;
type StatusFilter = 'all' | 'unpaid' | 'paid' | 'refunded';

export default function InvoiceListPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, json } = await fetchBillingJson('/api/portal/purchases');
      const body = json as { invoices?: InvoiceRow[] };
      if (!ok) {
        setInvoices([]);
        setError(billingApiError(json, 'Invoices could not be loaded.'));
        return;
      }
      setError('');
      setInvoices(Array.isArray(body.invoices) ? body.invoices : []);
    } catch {
      setInvoices([]);
      setError('Invoices could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((row) => {
      const status = rowStatus(row);
      if (statusFilter === 'unpaid' && !isUnpaidStatus(status)) return false;
      if (statusFilter === 'paid' && !isPaidStatus(status)) return false;
      if (statusFilter === 'refunded' && !isRefundedStatus(status)) return false;
      if (!q) return true;
      return [row.invoice_number, row.status, row.id, row.order_id].some((value) =>
        String(value || '').toLowerCase().includes(q),
      );
    });
  }, [invoices, search, statusFilter]);

  const unpaid = invoices.filter((row) => isUnpaidStatus(rowStatus(row)));
  const gstKnown = invoices.filter((row) => presentInvoiceTax(row).taxKnown).length;
  const amountDue = unpaid.reduce((sum, invoice) => sum + (invoiceAmountDueRupees(invoice) || 0), 0);

  return (
    <div className="space-y-4">
      <BillingDeskTabs />
      <ConsolePageHeader
        title="Invoices"
        description="Stored invoice rows for this account. Tax follows the stored tax profile. Missing tax is shown as unavailable."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Invoices' }]}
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
        detail="Pay invoice collects from the wallet first, then opens a Razorpay payment link."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Invoices" value={loading || error ? null : invoices.length} />
        <HonestMeter label="Unpaid" value={loading || error ? null : unpaid.length} />
        <HonestMeter label="Amount due" value={loading || error ? null : formatInr(amountDue)} />
        <HonestMeter label="GST stored" value={loading || error ? null : gstKnown} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter invoice number or status">
        <label className="text-xs text-text-muted-v4 flex items-center gap-2">
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            className="rounded border border-hairline bg-ink px-2 py-1.5 text-sm"
          >
            <option value="all">All</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </label>
      </ConsoleToolbar>
      {error ? (
        <ConsoleEmpty title="Invoices could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading invoices…
        </p>
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <ConsoleEmpty title="No invoices stored" hint="Empty stays empty until an order is invoiced." />
      ) : null}
      {!loading && !error && filtered.length > 0 ? (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Amount due</th>
                <th>GST</th>
                <th>Created</th>
                <th>Pay</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((invoice) => {
                const status = rowStatus(invoice);
                const tax = presentInvoiceTax(invoice);
                const amount = invoiceRupees(invoice);
                const due = invoiceAmountDueRupees(invoice);
                return (
                  <tr key={String(invoice.id)}>
                    <td>
                      <Link href={`/portal/invoice/${String(invoice.id)}`} className="row-link">
                        {typeof invoice.invoice_number === 'string' && invoice.invoice_number
                          ? invoice.invoice_number
                          : String(invoice.id).slice(0, 8)}
                      </Link>
                    </td>
                    <td>{status}</td>
                    <td>{amount == null ? 'Amount not stored' : formatInr(amount)}</td>
                    <td>{isUnpaidStatus(status) ? (due == null ? 'Amount not stored' : formatInr(due)) : '—'}</td>
                    <td>
                      {tax.taxKnown && tax.taxAmount != null
                        ? `${tax.taxLineLabel}: ${formatInr(tax.taxAmount)}`
                        : 'Tax unavailable'}
                      {tax.gstin ? ` · ${tax.gstin}` : ''}
                    </td>
                    <td>{formatWhen(invoice.created_at)}</td>
                    <td>{isUnpaidStatus(status) ? <PayInvoiceButton invoiceId={String(invoice.id)} /> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
