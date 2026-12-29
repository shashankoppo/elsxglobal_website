'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { ProvisioningTracker } from '@/components/portal/provisioning-tracker';
import { SkeletonCard } from '@/components/ui/skeleton-loaders';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { formatPaise } from '@/lib/i18n';
import {
  opsKindCounts,
  type OpsHealth,
  type OpsNextAction,
  type OpsResource,
  type OpsTopologyNode,
} from '@/lib/portal/opsConsole';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';

type ConsolePayload = {
  resources: OpsResource[];
  desks: Array<{ id: string; name: string; href: string }>;
  invoices: Array<{ id: string; number: string; status: string }>;
  tickets: Array<{ id: string; title: string; status: string }>;
  nextActions: OpsNextAction[];
  health?: OpsHealth;
  topology?: OpsTopologyNode[];
  usage?: {
    available: boolean;
    days: number;
    recordCount: number;
    totalPaise: number;
    uninvoicedPaise: number;
    products: Array<{ productType: string; label: string; records: number; amountPaise: number }>;
  };
};

export default function PortalDashboardPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ConsolePayload | null>(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const supabase = createClient();
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.replace('/portal/login?redirect=%2Fportal%2Fdashboard%2F');
      return;
    }
    setEmail(authData.user.email || '');
    try {
      const res = await fetch('/api/portal/console/');
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.replace('/portal/login?redirect=%2Fportal%2Fdashboard%2F');
        return;
      }
      if (!res.ok) {
        setPayload(null);
        setLoadError('Dashboard records could not be loaded.');
        return;
      }
      setPayload((json.data || json) as ConsolePayload);
    } catch {
      setPayload(null);
      setLoadError('Dashboard records could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const resources = useMemo(() => payload?.resources || [], [payload]);
  const pendingCount = resources.filter((row) => /pending|provisioning|awaiting/.test(row.status)).length;
  const kinds = opsKindCounts(resources);
  const openTickets = (payload?.tickets || []).filter((row) => ['open', 'pending', 'in_progress'].includes(row.status.toLowerCase())).length;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-muted/40" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Account dashboard"
        description={`Signed in as ${email || 'this account'}. This dashboard reads the same stored inventory as the operations console.`}
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Dashboard' }]}
        actions={
          <>
            <Link href="/portal/console" className="console-btn" data-variant="primary">Open operations console</Link>
            <ConsoleBtn onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
          </>
        }
        metrics={[
          { label: 'Resources', value: resources.length, tone: 'signal' },
          { label: 'Ready', value: payload?.health?.active ?? 0, tone: 'good' },
          { label: 'Open tickets', value: openTickets, tone: openTickets ? 'warn' : 'default' },
          { label: 'Usage 30d', value: payload?.usage?.available ? formatPaise(payload.usage.totalPaise) : '—' },
        ]}
      />

      {loadError ? (
        <p className="text-sm text-error">{loadError} Live account rows are hidden until this load succeeds.</p>
      ) : null}

      {pendingCount > 0 ? (
        <ProvisioningTracker
          pendingCount={pendingCount}
          hasReadyService={resources.some((row) => row.kind === 'compute' && Boolean(row.ipAddress))}
        />
      ) : null}

      {(payload?.nextActions || []).length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {(payload?.nextActions || []).map((action) => (
            <Link key={action.id} href={action.href} className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-[12px] hover:border-signal">
              {action.label}
            </Link>
          ))}
        </div>
      ) : null}

      {!loadError && resources.length === 0 ? (
        <ConsoleEmpty
          title="No owned products yet"
          hint="Order a server, domain, or mailbox. The console fills in after the row is saved."
          action={<Link href="/vaulthost/pricing" className="console-btn" data-variant="primary">Browse plans</Link>}
        />
      ) : null}

      <div className="grid lg:grid-cols-2 gap-3">
        <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Inventory mix</h2>
            <Link href="/portal/console" className="text-[12px] text-signal">Console inventory</Link>
          </div>
          {kinds.map((row) => (
            <div key={row.kind} className="flex justify-between text-[12px]">
              <span>{row.label}</span>
              <span>{row.count}</span>
            </div>
          ))}
          {kinds.length === 0 && !loadError ? <p className="text-[12px] text-text-muted-v4">Nothing to chart until a product is saved.</p> : null}
        </section>
        <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Shared names</h2>
            <Link href="/portal/console" className="text-[12px] text-signal">Open topology</Link>
          </div>
          {(payload?.topology || []).slice(0, 5).map((node) => (
            <div key={node.key} className="text-[12px]">
              <p className="font-mono">{node.label}</p>
              <p className="text-text-muted-v4">{node.resources.map((row) => row.group).join(' · ')}</p>
            </div>
          ))}
          {(payload?.topology || []).length === 0 && !loadError ? (
            <p className="text-[12px] text-text-muted-v4">Hostnames appear after a server, domain, or mailbox is saved.</p>
          ) : null}
        </section>
        <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent services</h2>
            <Link href="/portal/service" className="text-[12px] text-signal">All services</Link>
          </div>
          {resources.filter((row) => ['compute', 'domain', 'email'].includes(row.kind)).slice(0, 6).map((row) => (
            <Link key={row.id} href={row.href} className="flex justify-between text-[12px] hover:text-signal">
              <span>{row.name}</span>
              <span>{row.status}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Usage snapshot</h2>
            <Link href="/portal/usage" className="text-[12px] text-signal">Explorer</Link>
          </div>
          {!payload?.usage?.available ? (
            <p className="text-[12px] text-text-muted-v4">Usage records could not be loaded.</p>
          ) : payload.usage.recordCount === 0 ? (
            <p className="text-[12px] text-text-muted-v4">No metered usage is stored for the last 30 days.</p>
          ) : (
            payload.usage.products.slice(0, 5).map((row) => (
              <div key={row.productType} className="flex justify-between text-[12px]">
                <span>{row.label}</span>
                <span className="font-mono">{formatPaise(row.amountPaise)}</span>
              </div>
            ))
          )}
        </section>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          ['/portal/console', 'Console'],
          ['/portal/analytics', 'Analytics'],
          ['/portal/billing', 'Billing'],
          ['/portal/support', 'Support'],
          ['/portal/domains', 'Domains'],
          ['/portal/email', 'Email'],
          ['/portal/organization', 'Organization'],
          ['/portal/access', 'Access'],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-md border border-hairline px-3 py-3 text-sm font-medium hover:border-signal">
            {label}
          </Link>
        ))}
      </div>
    </div>
  );
}
