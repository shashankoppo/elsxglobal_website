'use client';

import Link from 'next/link';
import { ACCOUNT_APP_IDS, appIdForPortalPath, checkoutForApp } from '@/lib/portal/entitlements';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';

export function EntitlementGate({
  pathname,
  enabledApps,
  catalogError,
  onRetry,
  children,
}: {
  pathname: string;
  enabledApps: Set<string> | null;
  catalogError?: string | null;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  const appId = appIdForPortalPath(pathname);
  if (!appId) return <>{children}</>;
  if ((ACCOUNT_APP_IDS as readonly string[]).includes(appId)) return <>{children}</>;
  if (!enabledApps) {
    return (
      <div className="space-y-3">
        {catalogError ? (
          <LeafErrorPanel
            message={catalogError}
            onRetry={onRetry || (() => undefined)}
          />
        ) : (
          <LeafLoadingPanel
            label="account catalog"
            hint="Paid desks stay closed until this account catalog finishes. Retry appears if the catalog request fails."
          />
        )}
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
