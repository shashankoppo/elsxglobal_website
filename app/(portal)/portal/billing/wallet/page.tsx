'use client';

import Link from 'next/link';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { WalletTopupButton } from '@/components/portal/WalletTopupButton';
import { formatPaiseAsInr, formatWhen } from '@/lib/billing/customerLedger';
import { useBillingSnapshot } from '@/hooks/use-billing-snapshot';

const DESK_WORKFLOW_ID = 'billing';

export default function BillingWalletPage() {
  const { snapshot, loading, error, unauthorized, reload } = useBillingSnapshot();
  const razorpayReady = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const wallet = snapshot?.wallet || null;
  const ledger = snapshot?.walletLedger || [];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Wallet"
        description="Prepaid balance used before a Razorpay remainder. Top-up opens Razorpay. No card is stored on this platform."
        breadcrumbs={[{ href: '/portal/billing', label: 'Billing' }, { label: 'Wallet' }]}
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
        detail="Wallet top-up uses Razorpay. Invoice collection applies the wallet first, including a partial balance."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter
          label="Balance"
          value={loading || error ? null : wallet ? formatPaiseAsInr(wallet.balance_paise) : 'No wallet row'}
        />
        <HonestMeter
          label="Lifetime credited"
          value={loading || error ? null : wallet ? formatPaiseAsInr(wallet.lifetime_credited_paise) : 'No wallet row'}
        />
        <HonestMeter label="Ledger rows" value={loading || error ? null : snapshot?.walletLedgerUnavailable ? null : ledger.length} />
      </div>

      {loading ? (
        <p className="text-sm text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading wallet…
        </p>
      ) : null}
      {error ? (
        <ConsoleEmpty
          title={unauthorized ? 'Sign in required' : 'Wallet could not be loaded'}
          hint={error}
          action={<ConsoleBtn onClick={() => void reload()}>Retry</ConsoleBtn>}
        />
      ) : null}

      {!loading && !error && snapshot ? (
        <>
          <section className="rounded border border-hairline p-4 space-y-2">
            {wallet ? (
              <p className="text-sm">
                Balance {formatPaiseAsInr(wallet.balance_paise) || 'not stored'} · Lifetime credited{' '}
                {formatPaiseAsInr(wallet.lifetime_credited_paise) || 'not stored'}
              </p>
            ) : (
              <ConsoleEmpty title="No prepaid balance is stored" hint="A top-up writes the wallet row after Razorpay verification." />
            )}
            <WalletTopupButton ownerUserId={snapshot.walletOwnerId || undefined} />
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Wallet movements</h2>
            {snapshot.walletLedgerUnavailable ? (
              <ConsoleEmpty title="Wallet ledger could not be loaded" hint="The balance above is independent of this list." />
            ) : ledger.length === 0 ? (
              <ConsoleEmpty title="No wallet movements are stored yet" hint="Empty stays empty until a top-up, invoice collection, or credit writes a row." />
            ) : (
              <div className="console-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Type</th>
                      <th>Description</th>
                      <th>Amount</th>
                      <th>Balance after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((row) => (
                      <tr key={row.id}>
                        <td>{formatWhen(row.created_at)}</td>
                        <td>{row.type || '—'}</td>
                        <td>{row.description || 'Wallet movement'}</td>
                        <td>{formatPaiseAsInr(row.amount_paise) || '—'}</td>
                        <td>{formatPaiseAsInr(row.balance_after_paise) || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="text-xs text-text-muted-v4">
            Unpaid invoices are collected from this wallet first.{' '}
            <Link href="/portal/invoice" className="text-signal underline">
              Open invoices
            </Link>
          </p>
        </>
      ) : null}
    </div>
  );
}
