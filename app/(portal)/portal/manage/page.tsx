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

function customerHref(href?: string) {
  const value = String(href || '').trim();
  if (!value.startsWith('/') || value.startsWith('/admin')) return '';
  return value;
}

export default function PortalManagePage() {
  const [apps, setApps] = useState<AppCard[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/portal/apps/')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        setApps(j.data?.apps || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PortalShell breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Manage' }]}>
      <div className="max-w-3xl mx-auto p-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Manage</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Start with a purchased service. Extra modules appear only after the matching plan is on this account.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link href="/portal/console" className="rounded-xl border border-border p-4 text-sm font-medium hover:border-signal">
            Operations console
          </Link>
          <Link href="/portal/service" className="rounded-xl border border-border p-4 text-sm font-medium hover:border-signal">
            My services
          </Link>
          <Link href="/portal/domains" className="rounded-xl border border-border p-4 text-sm font-medium hover:border-signal">
            Domains
          </Link>
          <Link href="/portal/email" className="rounded-xl border border-border p-4 text-sm font-medium hover:border-signal">
            Email mailboxes
          </Link>
          <Link href="/portal/cloud" className="rounded-xl border border-border p-4 text-sm font-medium hover:border-signal">
            Cloud desks
          </Link>
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        {loading ? <p className="text-sm text-muted-foreground">Loading enabled modules…</p> : null}
        {!loading && !error && apps.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No extra modules are enabled. Enable them in{' '}
            <Link href="/portal/marketplace" className="text-signal underline">
              Modules
            </Link>
            .
          </p>
        ) : null}
        <div className="grid sm:grid-cols-2 gap-3">
          {apps.map((a) => {
            const badge = maturityBadge(a.maturity);
            const manageHref = customerHref(a.manageHref);
            const settingsHref = customerHref(a.settingsHref);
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
                  {manageHref ? (
                    <Link href={manageHref} className="text-signal underline">
                      Open
                    </Link>
                  ) : null}
                  {settingsHref ? (
                    <Link href={settingsHref} className="text-signal underline">
                      Settings
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PortalShell>
  );
}
