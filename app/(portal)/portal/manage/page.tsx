'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/portal/PortalShell';

type AppCard = {
  id: string;
  name: string;
  manageHref?: string;
  settingsHref?: string;
  maturity: string;
  category: string;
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
            API-first index of enabled platform apps. Staff toggles live under Admin → Platform apps.
          </p>
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          {apps.map((a) => (
            <div key={a.id} className="rounded-xl border border-border p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <h2 className="font-medium text-sm">{a.name}</h2>
                <span className="text-[10px] uppercase text-muted-foreground">{a.maturity}</span>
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
          ))}
        </div>
      </div>
    </PortalShell>
  );
}
