'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { formatInr, invoiceRupees, isPaidStatus, isUnpaidStatus, rowStatus } from '@/lib/billing/customerLedger';

const DESK_WORKFLOW_ID = 'usage';

type InvoiceRow = Record<string, unknown>;

export default function InvoiceListPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/portal/purchases', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInvoices([]);
        setError(typeof json.error === 'string' ? json.error : 'Invoices could not be loaded.');
        return;
      }
      setError('');
      setInvoices(Array.isArray(json.invoices) ? json.invoices : []);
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
    if (!q) return invoices;
    return invoices.filter((row) =>
      [row.invoice_number, row.status, row.id, row.order_id].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [invoices, search]);

  const unpaid = invoices.filter((row) => isUnpaidStatus(rowStatus(row)));
  const gstKnown = invoices.filter((row) => presentInvoiceTax(row).taxKnown).length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Invoices"
        description="Stored invoice rows for this account. Tax follows the stored tax profile. Missing tax is shown as unavailable."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Invoices' }]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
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
        <HonestMeter label="Paid" value={loading || error ? null : invoices.filter((row) => isPaidStatus(rowStatus(row))).length} />
        <HonestMeter label="GST stored" value={loading || error ? null : gstKnown} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter invoice number or status" />
      {error ? (
        <ConsoleEmpty title="Invoices could not be loaded" hint={error} action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>} />
      ) : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading invoices…</p> : null}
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
                <th>GST</th>
                <th>Pay</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((invoice) => {
                const status = rowStatus(invoice);
                const tax = presentInvoiceTax(invoice);
                const amount = invoiceRupees(invoice);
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
                    <td>
                      {tax.taxKnown && tax.taxAmount != null
                        ? `${tax.taxLineLabel}: ${formatInr(tax.taxAmount)}`
                        : 'Tax unavailable'}
                      {tax.gstin ? ` · ${tax.gstin}` : ''}
                    </td>
                    <td>
                      {isUnpaidStatus(status) ? <PayInvoiceButton invoiceId={String(invoice.id)} /> : '—'}
                    </td>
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
