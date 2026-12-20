'use client';

import Link from 'next/link';
import { Server, Clock, CheckCircle2, Loader2 } from 'lucide-react';

type Props = {
  /** How many services are still waiting for staff credential delivery */
  pendingCount?: number;
  /** True when at least one service already has an IP / credentials */
  hasReadyService?: boolean;
};

/**
 * Honest post-payment status — does NOT fake a deploy timer.
 * Manual fulfillment: paid → pending_provisioning until staff deliver IP/credentials.
 */
export function ProvisioningTracker({ pendingCount = 1, hasReadyService = false }: Props) {
  const waiting = pendingCount > 0 && !hasReadyService;

  return (
    <div className="v4-panel p-8 rounded-2xl max-w-md mx-auto relative overflow-hidden bg-ink-surface-2 border border-hairline shadow-2xl">
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/20 rounded-full blur-[80px] pointer-events-none" />
      <div className="relative z-10 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-ink-surface border border-hairline mb-4 shadow-inner">
          {waiting ? (
            <Loader2 className="h-8 w-8 text-signal animate-spin" />
          ) : hasReadyService ? (
            <CheckCircle2 className="h-8 w-8 text-good" />
          ) : (
            <Server className="h-8 w-8 text-primary" />
          )}
        </div>
        <h3 className="text-xl font-bold text-text-primary-v4">
          {waiting ? 'Payment received — setup in progress' : hasReadyService ? 'Credentials delivered' : 'Order status'}
        </h3>
        <p className="text-sm text-text-muted-v4 mt-2">
          {waiting
            ? `${pendingCount} service${pendingCount === 1 ? '' : 's'} waiting for staff to deliver IP and login details. This is not automatic hypervisor boot.`
            : 'Open your service page for IP, SSH, and console access.'}
        </p>

        <ul className="mt-6 space-y-3 text-left text-sm">
          <li className="flex items-center gap-3 text-good">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Payment verified
          </li>
          <li className={`flex items-center gap-3 ${waiting ? 'text-signal' : 'text-good'}`}>
            {waiting ? <Clock className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {waiting ? 'Awaiting credentials from ops' : 'Credentials available'}
          </li>
        </ul>

        <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
          <Link
            href="/portal/service"
            className="inline-flex items-center justify-center rounded-lg bg-signal text-black px-4 py-2 text-sm font-semibold"
          >
            View hosting slices
          </Link>
          <Link
            href="/portal/support"
            className="inline-flex items-center justify-center rounded-lg border border-hairline px-4 py-2 text-sm"
          >
            Contact support
          </Link>
        </div>
      </div>
    </div>
  );
}
