'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { formatPaiseAsInr, formatWhen, isUnpaidStatus, rowStatus } from '@/lib/billing/customerLedger';
import { subscriptionDisplayPaise } from '@/lib/billing/subscriptionAmount';
import { PLAN_REGISTRY } from '@/lib/platform/plan-registry';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';

export default function BillingSubscriptionsPage() {
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const [actionError, setActionError] = useState('');
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const subscriptions = snapshot?.subscriptions || [];
  const invoices = snapshot?.invoices || [];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Subscriptions"
        description="Renewal stays on this same service. Auto-renew opens a payable invoice. No card is stored."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Subscriptions' }]}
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
        detail="If the wallet covers a renewal invoice it is collected automatically; otherwise you pay the Razorpay link."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Subscriptions" value={loading || error ? null : subscriptions.length} />
        <HonestMeter
          label="Auto-renew on"
          value={loading || error ? null : subscriptions.filter((row) => Boolean(row.auto_renew)).length}
        />
        <HonestMeter
          label="Open renewal invoices"
          value={
            loading || error
              ? null
              : invoices.filter((invoice) => invoice.subscription_id && isUnpaidStatus(rowStatus(invoice))).length
          }
        />
      </div>
      {actionError ? <p className="text-sm text-red-400">{actionError}</p> : null}
      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading subscriptions…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Subscriptions could not be loaded'}
          hint={error}
          action={<ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>}
        />
      ) : null}
      {!loading && !error && subscriptions.length === 0 ? (
        <ConsoleEmpty title="No subscription is stored yet" hint="A subscription appears after a paid server or plan exists." />
      ) : null}
      {!loading && !error
        ? subscriptions.map((sub) => {
            const plan =
              PLAN_REGISTRY.find((item) => item.id === sub.plan_id) ||
              PLAN_REGISTRY.find((item) => item.name === sub.plan_name);
            const openRenewal = invoices.find(
              (invoice) => String(invoice.subscription_id || '') === String(sub.id) && isUnpaidStatus(rowStatus(invoice)),
            );
            const renewHref = openRenewal
              ? `/portal/invoice/${String(openRenewal.id)}`
              : plan?.category === 'domains' && sub.service_id
                ? `/portal/domains/?id=${sub.service_id}`
                : plan && sub.service_id
                  ? `/vaulthost/checkout?plan=${plan.id}&renewal=${sub.service_id}`
                  : '/portal/billing';
            return (
              <article key={String(sub.id)} className="rounded border border-hairline p-4 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{String(sub.plan_name || 'Plan')}</h2>
                  <span className="text-sm">{formatPaiseAsInr(subscriptionDisplayPaise(sub)) || 'Amount not stored'}</span>
                </div>
                <p className="text-sm text-text-secondary-v4">
                  {String(sub.billing_cycle || 'monthly')} · {String(sub.status || 'active')} · period ends {formatWhen(sub.current_period_end)}
                </p>
                <p className="text-xs text-text-muted-v4">
                  {sub.auto_renew
                    ? 'Auto-renew is on. A pending invoice is opened before the period ends. Pay it to extend this same service.'
                    : 'Auto-renew is off. This service stays until the period ends.'}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href={renewHref} className="text-sm text-signal hover:underline">
                    {openRenewal ? 'Pay the open renewal invoice' : 'Pay the next period'}
                  </Link>
                  {openRenewal ? <PayInvoiceButton invoiceId={String(openRenewal.id)} /> : null}
                  <button
                    type="button"
                    className="text-sm text-text-secondary-v4 hover:text-text-primary-v4"
                    onClick={async () => {
                      setActionError('');
                      const res = await fetch('/api/portal/subscription', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ subscriptionId: sub.id, autoRenew: !sub.auto_renew }),
                      });
                      const json = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        setActionError((json as { error?: string }).error || 'Renewal setting could not be saved');
                        return;
                      }
                      await reload();
                    }}
                  >
                    {sub.auto_renew ? 'Turn auto-renew off' : 'Turn auto-renew on'}
                  </button>
                </div>
              </article>
            );
          })
        : null}
    </div>
  );
}
