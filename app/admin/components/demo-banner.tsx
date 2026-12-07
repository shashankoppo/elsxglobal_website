'use client';

import { AlertTriangle } from 'lucide-react';

/** Honesty banner for non-live Cloud/Edge demo surfaces. */
export function DemoNotLiveBanner({ surface }: { surface: string }) {
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[12px] text-amber-700 dark:text-amber-300">
      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Demo surface — not live production telemetry</p>
        <p className="opacity-90">
          {surface} shows illustrative UI only. Do not use these numbers for operations, billing, or
          public claims. Enable with <code className="font-mono">NEXT_PUBLIC_ENABLE_FLEET_DEMO=true</code>{' '}
          when presenting demos.
        </p>
      </div>
    </div>
  );
}
