'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Overall = 'operational' | 'degraded' | 'outage' | 'unknown';

function labelFor(status: Overall, compact: boolean) {
  if (status === 'operational') return compact ? 'Operational' : 'All Systems Operational';
  if (status === 'degraded') return compact ? 'Degraded' : 'Degraded Performance';
  if (status === 'outage') return compact ? 'Disruption' : 'Service Disruption';
  return compact ? 'Status' : 'Checking status';
}

function toneFor(status: Overall) {
  if (status === 'operational') return { wrap: 'border-good/20 bg-good/5', text: 'text-good', dot: 'v4-live-dot' };
  if (status === 'degraded') return { wrap: 'border-amber-500/30 bg-amber-500/10', text: 'text-amber-400', dot: 'h-1.5 w-1.5 rounded-full bg-amber-400' };
  if (status === 'outage') return { wrap: 'border-red-500/30 bg-red-500/10', text: 'text-red-400', dot: 'h-1.5 w-1.5 rounded-full bg-red-400' };
  return { wrap: 'border-hairline bg-ink-surface-2', text: 'text-text-muted-v4', dot: 'h-1.5 w-1.5 rounded-full bg-zinc-400' };
}

export function LiveStatusChip({ compact = false }: { compact?: boolean }) {
  const [overall, setOverall] = useState<Overall>('unknown');

  useEffect(() => {
    let active = true;
    fetch('/api/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('status_http');
        return res.json();
      })
      .then((json) => {
        if (!active) return;
        const value = String(json?.overall || 'unknown');
        if (value === 'operational' || value === 'degraded' || value === 'outage') setOverall(value);
        else setOverall('unknown');
      })
      .catch(() => {
        if (active) setOverall('unknown');
      });
    return () => {
      active = false;
    };
  }, []);

  const tone = toneFor(overall);
  return (
    <Link
      href="/vaulthost/status"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-chip border ${tone.wrap}`}
    >
      <span className={tone.dot} />
      <span className={`v4-readout text-[10px] uppercase tracking-widest ${tone.text}`}>
        {labelFor(overall, compact)}
      </span>
    </Link>
  );
}
