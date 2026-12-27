'use client';

import { Database } from 'lucide-react';

export function D1SQLConsole() {
  return (
    <div className="v4-panel rounded-3xl border border-hairline bg-ink p-6">
      <div className="flex items-center gap-2">
        <Database className="h-4 w-4 text-signal" />
        <h3 className="text-sm font-semibold text-text-primary-v4">SQL console</h3>
      </div>
      <p className="text-sm text-text-secondary-v4 mt-3 leading-relaxed">
        No database is attached to this page. Request counts, tenant names, and query timings are not published. Connection fields appear on the portal desk only after a host is recorded. The query runner stays unattached until a PostgreSQL host and credentials are recorded.
      </p>
    </div>
  );
}
