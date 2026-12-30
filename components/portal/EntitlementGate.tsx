'use client';

import Link from 'next/link';
import { ACCOUNT_APP_IDS, appIdForPortalPath, checkoutForApp } from '@/lib/portal/entitlements';

export function EntitlementGate({
  pathname,
  enabledApps,
  children,
}: {
  pathname: string;
  enabledApps: Set<string> | null;
  children: React.ReactNode;
}) {
  const appId = appIdForPortalPath(pathname);
  if (!appId) return <>{children}</>;
  if ((ACCOUNT_APP_IDS as readonly string[]).includes(appId)) return <>{children}</>;
  if (!enabledApps) {
    return (
      <div className="rounded-xl border border-hairline bg-ink-surface p-6 space-y-2">
        <p className="text-sm font-medium text-text-primary-v4">Checking which products are on this account</p>
        <p className="text-xs text-text-muted-v4">Paid desks stay closed until the account catalog loads.</p>
      </div>
    );
  }
  if (enabledApps.has(appId)) return <>{children}</>;
  return (
    <div className="rounded-xl border border-hairline bg-ink-surface p-6 space-y-3">
      <p className="text-sm font-medium text-text-primary-v4">This desk is not on your account</p>
      <p className="text-sm text-text-secondary-v4">
        This control desk opens after the matching plan is paid and recorded on the account. Other products do not unlock it.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={checkoutForApp(appId)} className="console-btn" data-variant="primary">
          View matching plans
        </Link>
        <Link href="/portal/service" className="console-btn">
          My services
        </Link>
      </div>
    </div>
  );
}
