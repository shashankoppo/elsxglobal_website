'use client';

import { Suspense } from 'react';
import { ResellerConsole } from '@/components/reseller/ResellerConsole';

export default function ResellerConsolePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading reseller console…</p>}>
      <ResellerConsole />
    </Suspense>
  );
}
