'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Box,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  Server,
  Shield,
  Zap,
} from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { CONTACT } from '@/lib/contact';
import { formatPaise } from '@/lib/i18n';
import {
  PORTAL_CLOUD_DESKS,
  PORTAL_USAGE_API,
  PORTAL_USAGE_PATH,
  snapshotFromDeskPayload,
  snapshotFromUsagePayload,
  type DeskSnapshot,
  type PortalCloudDesk,
  type PortalCloudDeskId,
  type UsageSnapshot,
} from '@/lib/cloud/portal-overview';
import { CLOUD_DESK_APP_IDS } from '@/lib/portal/entitlements';

const DESK_ICONS: Record<PortalCloudDeskId, typeof Zap> = {
  storage: HardDrive,
  database: Database,
  dns: Globe,
  kv: KeyRound,
  workers: Zap,
  pages: Globe,
  queues: Box,
  tunnels: Lock,
  containers: Server,
  cdn: Globe,
  waf: Shield,
  onion: Lock,
  ai: Bot,
};

type DeskState = DeskSnapshot | { status: 'loading' };

export default function CloudOverviewPage() {
  const [desks, setDesks] = useState<Record<string, DeskState>>({});
  const [usage, setUsage] = useState<UsageSnapshot | { status: 'loading' }>({ status: 'loading' });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [entitledDesks, setEntitledDesks] = useState<PortalCloudDesk[]>([]);
  const [appsError, setAppsError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setUsage({ status: 'loading' });
    setAppsError('');
    let desksToLoad: PortalCloudDesk[] = [];
    try {
      const appsRes = await fetch('/api/portal/apps/');
      const appsJson = await appsRes.json().catch(() => ({}));
      if (!appsRes.ok) throw new Error(typeof appsJson.error === 'string' ? appsJson.error : 'Cloud apps could not be loaded');
      const ids = new Set<string>((appsJson.data?.apps || []).map((app: { id: string }) => String(app.id)));
      desksToLoad = PORTAL_CLOUD_DESKS.filter((desk) => ids.has(CLOUD_DESK_APP_IDS[desk.id] || desk.id));
    } catch (err) {
      desksToLoad = [];
      setAppsError(err instanceof Error ? err.message : 'Cloud apps could not be loaded');
    }
    setEntitledDesks(desksToLoad);
    const next: Record<string, DeskState> = {};
    for (const desk of desksToLoad) next[desk.id] = { status: 'loading' };
    setDesks(next);

    const usagePromise = (async () => {
      try {
        const res = await fetch(PORTAL_USAGE_API);
        const json = await res.json().catch(() => ({}));
        setUsage(snapshotFromUsagePayload(json, res.ok));
      } catch {
        setUsage({ status: 'error', error: 'Usage could not be loaded.' });
      }
    })();

    await Promise.all(
      desksToLoad.map(async (desk) => {
        try {
          const res = await fetch(desk.api);
          const json = await res.json().catch(() => ({}));
          setDesks((prev) => ({ ...prev, [desk.id]: snapshotFromDeskPayload(desk, json, res.ok) }));
        } catch {
          setDesks((prev) => ({
            ...prev,
            [desk.id]: { status: 'error', error: `${desk.title} could not be loaded.` },
          }));
        }
      }),
    );

    await usagePromise;
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const snapshots = useMemo(
    () => entitledDesks.map((desk) => desks[desk.id] || { status: 'loading' as const }),
    [desks, entitledDesks],
  );

  const loadedOk = snapshots.filter((row) => row.status === 'ok');
  const failed = snapshots.filter((row) => row.status === 'error').length;
  const inUse = loadedOk.filter((row) => row.status === 'ok' && row.count > 0).length;
  const resourceTotal = loadedOk.reduce((sum, row) => (row.status === 'ok' ? sum + row.count : sum), 0);
  const allEmpty = !loading && failed === 0 && entitledDesks.length > 0 && loadedOk.length === entitledDesks.length && resourceTotal === 0;

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entitledDesks;
    return entitledDesks.filter(
      (desk) =>
        desk.title.toLowerCase().includes(q) ||
        desk.category.toLowerCase().includes(q) ||
        desk.inventory.toLowerCase().includes(q) ||
        desk.limits.toLowerCase().includes(q),
    );
  }, [filter, entitledDesks]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Cloud overview"
        description="Paid inventory desks for this account. Only products on a matching plan appear. Adapter or runtime status is copied from that desk. Empty inventory stays empty. A live global CDN, WAF fleet, isolate fabric, edge KV, tunnel map, queue broker, container orchestrator, or Tor hidden-service fleet is unpublished on this hub."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Cloud' },
        ]}
        actions={
          <>
            <ConsoleChip tone="signal">
              <Layers className="h-3 w-3" />
              {entitledDesks.length} desks
            </ConsoleChip>
            <ConsoleBtn onClick={() => void loadOverview()} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
          </>
        }
        metrics={[
          { label: 'Desks', value: entitledDesks.length },
          { label: 'In use', value: loading ? '—' : inUse, tone: 'signal' },
          { label: 'Inventory rows', value: loading ? '—' : resourceTotal },
          { label: 'Unread desks', value: loading ? '—' : failed, tone: failed > 0 ? 'warn' : 'good' },
          {
            label: 'Usage rows (30d)',
            value: usage.status === 'loading' ? '—' : usage.status === 'ok' ? usage.recordCount : 'Unread',
          },
        ]}
      />

      {appsError ? <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{appsError}</p> : null}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-md border border-hairline bg-ink-surface p-3">
          <p className="text-[12px] font-medium text-text-primary-v4">1. Open a desk</p>
          <p className="text-[11.5px] text-text-muted-v4 mt-1 leading-snug">
            Create buckets, zones, keys, workers, projects, queues, tunnels, namespaces, CDN or WAF
            policies, onion hosting requests, and AI keys on the matching signed-in desk. Counts below are those stored rows.
          </p>
        </div>
        <div className="rounded-md border border-hairline bg-ink-surface p-3">
          <p className="text-[12px] font-medium text-text-primary-v4">2. Read adapter status</p>
          <p className="text-[11.5px] text-text-muted-v4 mt-1 leading-snug">
            Saving a row is inventory. Runtime, connector health, cache hits, broker delivery, and
            live blocking appear only when that adapter is configured and answers on the desk.
          </p>
        </div>
        <div className="rounded-md border border-hairline bg-ink-surface p-3">
          <p className="text-[12px] font-medium text-text-primary-v4">3. Check stored usage</p>
          <p className="text-[11.5px] text-text-muted-v4 mt-1 leading-snug">
            The usage explorer reads stored usage_records. Metered writers today are object storage,
            tunnels, and AI tokens. Other cloud desks stay labeled unmetered.
          </p>
          <Link href={PORTAL_USAGE_PATH} className="inline-flex mt-2 text-[12px] text-signal hover:underline">
            Open usage and cost
          </Link>
        </div>
      </section>

      {!loading && entitledDesks.length === 0 ? (
        <ConsoleEmpty
          title="No cloud products on this account"
          hint="Cloud desks open after the matching plan is paid. A VPS or domain purchase does not unlock storage, CDN, or other modules."
          action={<Link href="/vaulthost/pricing" className="console-btn" data-variant="primary">View cloud plans</Link>}
        />
      ) : null}

      {allEmpty ? (
        <ConsoleEmpty
          title="No cloud inventory on this account yet"
          hint="Create the first row on a paid desk. This overview does not invent sample buckets, keys, or policies."
        />
      ) : null}

      <ConsoleToolbar
        search={filter}
        onSearchChange={setFilter}
        searchPlaceholder="Filter desks…"
      />

      {loading && snapshots.every((row) => row.status === 'loading') ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-text-muted-v4" />
        </div>
      ) : filtered.length === 0 ? (
        <ConsoleEmpty title="No matching desks" hint="Clear the filter to see the paid inventory catalog." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((desk) => {
            const Icon = DESK_ICONS[desk.id];
            const state = desks[desk.id] || { status: 'loading' as const };
            return (
              <article key={desk.id} className="rounded-md border border-hairline bg-ink-surface p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 mt-0.5 text-signal shrink-0" />
                    <div className="min-w-0">
                      <Link href={desk.href} className="text-[13px] font-medium text-text-primary-v4 hover:text-signal">
                        {desk.title}
                      </Link>
                      <p className="text-[11.5px] text-text-muted-v4 mt-0.5 leading-snug">{desk.inventory}</p>
                    </div>
                  </div>
                  <ConsoleChip>{desk.category}</ConsoleChip>
                </div>

                <p className="text-[11.5px] text-text-muted-v4 leading-snug">{desk.limits}</p>

                {state.status === 'loading' ? (
                  <p className="text-[12px] text-text-muted-v4">Reading this desk…</p>
                ) : state.status === 'error' ? (
                  <p className="text-[12px] text-amber-300">{state.error}</p>
                ) : (
                  <>
                    <p className="text-[12px] text-text-primary-v4">
                      <span className="tabular-nums font-semibold">{state.count}</span> {desk.countNoun}
                      {state.extra ? <span className="text-text-muted-v4"> · {state.extra}</span> : null}
                    </p>
                    <div>
                      <p className="text-[12px] font-medium text-text-secondary-v4">{state.runtimeTitle}</p>
                      <p className="text-[11.5px] text-text-muted-v4 leading-snug mt-0.5">{state.runtimeDetail}</p>
                    </div>
                  </>
                )}

                <div className="mt-auto pt-1">
                  <Link href={desk.href} className="console-btn h-7 text-[11.5px]">
                    Open desk
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-medium text-text-primary-v4">Usage explorer</h2>
            <p className="text-[11.5px] text-text-muted-v4 mt-1 leading-snug">
              Stored meter rows for this account over the last 30 days. Empty meters stay empty.
              Unmetered products are labeled; they are not painted as zero telemetry.
            </p>
          </div>
          <Link href={PORTAL_USAGE_PATH} className="console-btn h-7 text-[11.5px] shrink-0">
            Open usage
          </Link>
        </div>
        {usage.status === 'loading' ? (
          <p className="text-[12px] text-text-muted-v4">Reading stored usage…</p>
        ) : usage.status === 'error' ? (
          <p className="text-[12px] text-amber-300">{usage.error}</p>
        ) : (
          <>
            <p className="text-[12px] text-text-primary-v4">
              <span className="tabular-nums font-semibold">{usage.recordCount}</span> stored rows
              {' · '}
              {formatPaise(usage.totalPaise)} recorded
              {usage.uninvoicedPaise > 0 ? ` · ${formatPaise(usage.uninvoicedPaise)} uninvoiced` : ''}
              {usage.truncated ? ' · window truncated at the explorer row limit' : ''}
            </p>
            {usage.recordCount === 0 ? (
              <p className="text-[11.5px] text-text-muted-v4">
                No usage_records are stored for this window. That is an empty meter, not a simulated zero bill.
              </p>
            ) : null}
            <p className="text-[11.5px] text-text-muted-v4 leading-snug">
              Metered: {usage.meteredLabels.join(', ')}. Unmetered inventory:{' '}
              {usage.unmeteredLabels.join(', ')}.
            </p>
          </>
        )}
      </section>

      <section className="rounded-md border border-hairline p-4 space-y-2">
        <h2 className="text-[13px] font-medium text-text-primary-v4">What this overview does not claim</h2>
        <ul className="text-[11.5px] text-text-muted-v4 space-y-1 leading-snug">
          <li>Live global CDN push, cache hit rates, or a PoP map.</li>
          <li>Live WAF blocking, hit counts, or a scrubbing network.</li>
          <li>A worldwide isolate deploy, Pages CDN preview, or edge KV replica map.</li>
          <li>A live queue broker, tunnel fleet map, or counted container orchestrator.</li>
          <li>A live Tor network, generated .onion addresses, or an anonymity SLA.</li>
          <li>S3-compatible public storage unless the storage desk reports a configured object-store adapter.</li>
        </ul>
        <p className="text-[11.5px] text-text-muted-v4">
          Support: {CONTACT.email.support} · {CONTACT.phone.primary}
        </p>
      </section>
    </div>
  );
}
