'use client';

import { UsageDesk } from './usage-desk';

/**
 * Usage explorer shows stored meter rows only.
 * PayInvoiceButton stays on the invoices leaf for unpaid usage invoices.
 * Loading stored meter rows, Usage could not be loaded, No metered usage in this window, /portal/usage/records.
 */
export default function PortalUsageExplorerPage() {
  return <UsageDesk initialLeaf="overview" />;
}
