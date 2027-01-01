'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type MonitorRow = { id: string; name: string; status: string; detail: string };
type Payload = { overall?: string; outageCount?: number; monitors?: MonitorRow[] };

export function EcosystemMonitorBanner() {
  const [payload, setPayload] = useState<Payload | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch('/api/status', { cache: 'no-store' })
        .then((res) => res.json())
        .then((json) => {
          if (!active) return;
          const monitors = Array.isArray(json?.components) ? json.components : [];
          const flagged = monitors.filter((row: MonitorRow) => row.status === 'outage' || row.status === 'degraded');
          setPayload({
            overall: json?.overall,
            outageCount: flagged.length,
            monitors: flagged.slice(0, 6),
          });
        })
        .catch(() => {
          if (active) setPayload({ overall: 'outage', outageCount: 1, monitors: [{ id: 'status', name: 'Status probe', status: 'outage', detail: 'status unread' }] });
        });
    };
    load();
    const timer = window.setInterval(load, 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!payload || payload.overall === 'operational' || !payload.outageCount) return null;

  return (
    <div className="border-b border-amber-700/30 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold uppercase tracking-wide">{payload.overall === 'outage' ? 'Monitor outage' : 'Monitor degraded'}</span>
        <span>{payload.outageCount} check{payload.outageCount === 1 ? '' : 's'} need attention.</span>
        <Link href="/portal/notifications" className="underline">Open alerts</Link>
        <Link href="/vaulthost/status" className="underline">Open status</Link>
      </div>
      {payload.monitors?.length ? (
        <p className="mt-1 text-amber-900 dark:text-amber-50/90">
          {payload.monitors.map((row) => `${row.name}: ${row.detail}`).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
