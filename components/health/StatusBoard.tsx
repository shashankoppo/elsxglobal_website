'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import {
  filterStatusComponents,
  groupStatusComponents,
  statusLabel,
  summarizeStatus,
  type ProbeStatus,
  type StatusPayload,
} from '@/lib/health/status-view';

export type HealthSnapshotView = {
  live: string | null;
  ready: string | null;
  liveError: string | null;
  readyError: string | null;
};

function statusDot(status: ProbeStatus) {
  if (status === 'operational') return 'bg-green-500';
  if (status === 'degraded') return 'bg-amber-500';
  if (status === 'outage') return 'bg-red-500';
  return 'bg-zinc-400';
}

function statusTone(status: ProbeStatus) {
  if (status === 'operational') return 'text-green-500';
  if (status === 'outage') return 'text-red-500';
  if (status === 'degraded') return 'text-amber-500';
  return 'text-text-muted-v4';
}

function bannerClass(status: ProbeStatus) {
  if (status === 'operational') return 'bg-green-500/10 border-green-500/30';
  if (status === 'outage') return 'bg-red-500/10 border-red-500/30';
  if (status === 'degraded') return 'bg-amber-500/10 border-amber-500/30';
  return 'bg-ink-surface border-hairline';
}

export function StatusBoard({
  data,
  health,
  error,
  loading,
  refreshing,
  onRefresh,
  variant = 'public',
}: {
  data: StatusPayload | null;
  health?: HealthSnapshotView | null;
  error: string | null;
  loading: boolean;
  refreshing?: boolean;
  onRefresh: () => void;
  variant?: 'public' | 'console';
}) {
  const [query, setQuery] = useState('');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const components = useMemo(() => data?.components || [], [data]);
  const summary = data?.summary || summarizeStatus(components);
  const filtered = useMemo(
    () => filterStatusComponents(components, query, issuesOnly),
    [components, query, issuesOnly],
  );
  const groups = useMemo(() => groupStatusComponents(filtered), [filtered]);
  const overall = data?.overall || 'unknown';
  const wrap = variant === 'public' ? 'v4-page' : '';
  const inner = variant === 'public' ? 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16' : 'space-y-4';

  return (
    <div className={wrap}>
      <div className={inner}>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className={variant === 'public' ? 'text-4xl font-bold text-text-primary-v4' : 'text-lg font-semibold text-text-primary-v4'}>
              {variant === 'public' ? 'Platform Status' : 'Live health probes'}
            </h1>
            <p className="mt-2 text-sm text-text-secondary-v4">
              Live probes from this deployment. Historical 90-day uptime is not published.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="v4-btn-secondary py-2 px-3 text-sm inline-flex items-center gap-2"
            disabled={loading || refreshing}
          >
            {loading || refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {refreshing ? 'Refreshing…' : 'Refresh probes'}
          </button>
        </div>

        {health ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 mb-6">
            <Meter label="Process liveness" value={health.live} error={health.liveError} />
            <Meter label="Dependency health" value={health.ready} error={health.readyError} />
            <Meter label="Status provenance" value={data?.provenance || null} />
            <Meter label="SLA target" value={data?.slaTarget || null} hint="Claimed target, not measured uptime" />
          </div>
        ) : null}

        <div className="mb-6 rounded-lg border border-hairline bg-ink-surface px-4 py-3 text-sm text-text-secondary-v4">
          <strong className="text-text-primary-v4">Live probes.</strong> Component health is measured from this
          deployment. SLA target: {data?.slaTarget || 'Unavailable'}. No fabricated 90-day uptime charts.
        </div>

        {loading && !data ? (
          <div className="space-y-3 rounded-lg border border-hairline p-4" role="status" aria-live="polite">
            <p className="text-sm font-medium text-text-primary-v4">Loading live status probes</p>
            <p className="text-xs text-text-muted-v4">The last published rows stay hidden until this probe finishes.</p>
            <div className="space-y-2" aria-hidden>
              <div className="h-8 rounded bg-muted/50" />
              <div className="h-8 rounded bg-muted/40" />
              <div className="h-8 rounded bg-muted/30" />
            </div>
          </div>
        ) : null}

        {data ? (
          <>
            <div className={`p-6 rounded-lg flex items-center gap-4 mb-6 border ${bannerClass(overall)}`}>
              {overall === 'operational' ? (
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              ) : overall === 'outage' ? (
                <XCircle className="w-8 h-8 text-red-500" />
              ) : (
                <AlertTriangle className="w-8 h-8 text-amber-500" />
              )}
              <div>
                <div className={`text-xl font-bold ${statusTone(overall)}`}>{statusLabel(overall)}</div>
                <div className="text-sm text-text-muted-v4 mt-1">
                  {data.checkedAt ? `Checked ${new Date(data.checkedAt).toLocaleString()}` : 'Checking…'}
                  {data.provenance === 'live' ? ' · provenance: live' : ''}
                  {refreshing ? ' · refreshing' : ''}
                </div>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 mb-6">
              <Meter label="Components" value={String(summary.total)} />
              <Meter label="Operational" value={String(summary.operational)} />
              <Meter label="Degraded" value={String(summary.degraded)} />
              <Meter label="Outage" value={String(summary.outage)} />
              <Meter label="Unknown" value={String(summary.unknown)} />
            </div>
          </>
        ) : null}

        {error ? (
          <PanelCard className="p-4 mb-6 border border-red-500/30 text-sm text-red-400">
            <p>{error}</p>
            <button type="button" onClick={onRefresh} className="mt-2 text-signal underline">
              Retry live probes
            </button>
          </PanelCard>
        ) : null}

        {data && components.length === 0 ? (
          <PanelCard className="p-6 mb-6">
            <p className="text-sm font-medium text-text-primary-v4">No probe rows</p>
            <p className="mt-1 text-sm text-text-secondary-v4">
              Empty stays empty until GET /api/status returns live component rows.
            </p>
          </PanelCard>
        ) : null}

        {data && components.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <label className="flex-1 min-w-[12rem]">
                <span className="sr-only">Filter components</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter components"
                  className="w-full rounded border border-hairline bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-text-secondary-v4">
                <input
                  type="checkbox"
                  checked={issuesOnly}
                  onChange={(event) => setIssuesOnly(event.target.checked)}
                />
                Issues only
              </label>
            </div>

            {filtered.length === 0 ? (
              <PanelCard className="p-6 mb-8">
                <p className="text-sm font-medium text-text-primary-v4">No matching components</p>
                <p className="mt-1 text-sm text-text-secondary-v4">Clear the filter to see every live probe row.</p>
              </PanelCard>
            ) : (
              groups.map((group) => (
                <section key={group.id} className="mb-8">
                  <h2 className="text-sm font-semibold text-text-primary-v4 mb-2">{group.label}</h2>
                  <div className="bg-ink rounded-lg border border-hairline overflow-hidden">
                    <div className="hidden sm:grid grid-cols-12 gap-4 p-4 bg-ink-surface text-sm font-medium text-text-muted-v4 border-b border-hairline">
                      <div className="col-span-5">Component</div>
                      <div className="col-span-2">Status</div>
                      <div className="col-span-2 text-right">Latency</div>
                      <div className="col-span-3 text-right">Detail</div>
                    </div>
                    <div className="divide-y divide-hairline">
                      {group.rows.map((component) => (
                        <div key={component.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 p-4 items-center">
                          <div className="sm:col-span-5 text-text-primary-v4 font-medium">{component.name}</div>
                          <div className="sm:col-span-2 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${statusDot(component.status)}`} />
                            <span className="text-sm text-text-secondary-v4 capitalize">{component.status}</span>
                          </div>
                          <div className="sm:col-span-2 sm:text-right text-sm text-text-secondary-v4">
                            {component.latencyMs != null ? `${component.latencyMs} ms` : '—'}
                          </div>
                          <div className="sm:col-span-3 sm:text-right text-sm text-text-muted-v4 break-words">
                            {component.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ))
            )}
          </>
        ) : null}

        {data ? (
          <PanelCard className="p-6 mb-8">
            <h2 className="text-lg font-semibold text-text-primary-v4 mb-3">Notes</h2>
            <ul className="space-y-2 text-sm text-text-secondary-v4 list-disc pl-5">
              {data.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
              <li>
                Incident updates: {CONTACT.email.support} · {CONTACT.phone.primary}
              </li>
            </ul>
            <p className="mt-4 text-xs text-text-muted-v4">
              JSON contracts:{' '}
              <Link href="/api/status/" className="text-signal">
                /api/status
              </Link>
              {' · '}
              <Link href="/api/health/" className="text-signal">
                /api/health
              </Link>
              {' · '}
              <Link href="/api/health/live/" className="text-signal">
                /api/health/live
              </Link>
            </p>
          </PanelCard>
        ) : null}
      </div>
    </div>
  );
}

function Meter({
  label,
  value,
  error,
  hint,
}: {
  label: string;
  value: string | null;
  error?: string | null;
  hint?: string;
}) {
  return (
    <div className="rounded border border-hairline px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-text-muted-v4">{label}</div>
      <div className="mt-1 text-sm font-medium text-text-primary-v4">{error || value || 'Unavailable'}</div>
      {hint ? <div className="mt-1 text-[11px] text-text-muted-v4">{hint}</div> : null}
    </div>
  );
}
