'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/portal/PortalShell';
import { maturityBadge } from '@/lib/marketplace/honesty';

type AppCard = {
  id: string;
  name: string;
  manageHref?: string;
  settingsHref?: string;
  maturity: string;
  category: string;
};

const maturityClass: Record<string, string> = {
  ga: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
  beta: 'bg-amber-500/10 text-amber-700 border-amber-500/30',
  alpha: 'bg-orange-500/10 text-orange-700 border-orange-500/30',
  roadmap: 'bg-muted text-muted-foreground border-border',
};

export default function PortalManagePage() {
  const [apps, setApps] = useState<AppCard[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/portal/apps')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        setApps(j.data?.apps || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  return (
    <PortalShell breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Manage' }]}>
      <div className="max-w-3xl mx-auto p-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Management directory</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Management directory for enabled apps. Download packs from{' '}
            <Link href="/portal/downloads" className="text-signal underline">
              Downloads
            </Link>
            , enable entitlements in{' '}
            <Link href="/portal/marketplace" className="text-signal underline">
              Modules
            </Link>
            , and open the{' '}
            <Link href="/reseller/" className="text-signal underline">
              reseller office
            </Link>{' '}
            for channel operations.
          </p>
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          {apps.map((a) => {
            const badge = maturityBadge(a.maturity);
            return (
              <div key={a.id} className="rounded-xl border border-border p-4 space-y-2">
                <div className="flex justify-between gap-2 items-start">
                  <h2 className="font-medium text-sm">{a.name}</h2>
                  <span
                    title={badge.hint}
                    className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 ${
                      maturityClass[badge.tone] || maturityClass.beta
                    }`}
                  >
                    {badge.label}
                  </span>
                </div>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {a.id} · {a.category}
                </p>
                <div className="flex flex-wrap gap-2 text-xs">
                  {a.manageHref && (
                    <Link href={a.manageHref} className="text-signal underline">
                      Open
                    </Link>
                  )}
                  {a.settingsHref && (
                    <Link href={a.settingsHref} className="text-signal underline">
                      Settings
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PortalShell>
  );
}
