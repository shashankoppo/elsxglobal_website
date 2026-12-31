'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayOrderButton } from '@/components/portal/PayOrderButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import {
  formatInr,
  formatWhen,
  isPaidStatus,
  isUnpaidStatus,
  rowStatus,
  statusToneClass,
  storedRupees,
} from '@/lib/billing/customerLedger';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';
type StatusFilter = 'all' | 'unpaid' | 'paid' | 'refunded';

export default function BillingOrdersPage() {
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const orders = useMemo(() => snapshot?.orders || [], [snapshot]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      const status = rowStatus(order);
      if (statusFilter === 'unpaid' && !isUnpaidStatus(status)) return false;
      if (statusFilter === 'paid' && !isPaidStatus(status)) return false;
      if (statusFilter === 'refunded' && status !== 'refunded') return false;
      if (!q) return true;
      return [order.id, order.plan_name, order.plan_id, order.status, order.payment_status, order.domain]
        .some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Orders"
        description="Stored checkout orders for this account. Unpaid orders can be paid again through Razorpay."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Orders' }]}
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
        detail="Pay now reopens Razorpay for an unpaid order. Coupons and wallet credits commit only after the atomic claim."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Orders" value={loading || error ? null : orders.length} />
        <HonestMeter label="Unpaid" value={loading || error ? null : orders.filter((row) => isUnpaidStatus(rowStatus(row))).length} />
        <HonestMeter label="Paid" value={loading || error ? null : orders.filter((row) => isPaidStatus(rowStatus(row))).length} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter plan, order id, or status">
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

      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading orders…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Orders could not be loaded'}
          hint={error}
          action={<ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>}
        />
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <ConsoleEmpty title="No orders match this filter" hint="Empty stays empty until checkout writes an order." />
      ) : null}
      {!loading && !error && filtered.length > 0 ? (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Tax</th>
                <th>Created</th>
                <th>Pay</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((order) => {
                const status = rowStatus(order);
                const tax = presentInvoiceTax(order);
                const amount = storedRupees(order.total);
                return (
                  <tr key={String(order.id)}>
                    <td>
                      <Link href={`/portal/billing/orders/${String(order.id)}`} className="row-link">
                        {typeof order.plan_name === 'string' && order.plan_name ? order.plan_name : String(order.id).slice(0, 8)}
                      </Link>
                    </td>
                    <td>
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs ${statusToneClass(status)}`}>
                        {status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>{amount == null ? 'Amount not stored' : formatInr(amount)}</td>
                    <td>{tax.taxKnown && tax.taxAmount != null ? formatInr(tax.taxAmount) : 'Tax unavailable'}</td>
                    <td>{formatWhen(order.created_at)}</td>
                    <td>{isUnpaidStatus(status) ? <PayOrderButton orderId={String(order.id)} /> : '—'}</td>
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
