'use client';

import { Suspense } from 'react';
import { ResellerConsole } from '@/components/reseller/ResellerConsole';
import { ResellerOfficeShell } from '@/components/reseller/ResellerOfficeShell';

export default function ResellerOfficePage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading reseller office…</p>}>
      <ResellerOfficeShell>
        <ResellerConsole office />
      </ResellerOfficeShell>
    </Suspense>
  );
}
