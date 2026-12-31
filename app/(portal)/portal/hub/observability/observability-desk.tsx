'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { StatusBoard, type HealthSnapshotView } from '@/components/health/StatusBoard';
import { parseWorkerMeterRows, parseWorkerMeters, WorkerMetersPanel, type WorkerMeterRow, type WorkerMetersView } from '@/components/health/WorkerMetersPanel';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import type { StatusPayload } from '@/lib/health/status-view';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { bucketCountsByDay, bucketSumsByDay } from '@/lib/portal/desk-series';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { LogsConsole } from '@/components/portal/desks/logsConsole';
import { TracesConsole } from '@/components/portal/desks/tracesConsole';
import { DashboardsConsole } from '@/components/portal/desks/dashboardsConsole';

const DESK_WORKFLOW_ID = 'obs-overview';

type NotificationRow = {
  id: string;
  type?: string;
  title?: string;
  message?: string;
  read?: boolean;
  severity?: string;
  href?: string | null;
  created_at?: string;
};

type SiteRow = { id: string; name?: string; domain?: string | null; is_active?: boolean };
type UsageRecord = { id: string; product_type?: string; quantity?: number; unit?: string; created_at?: string | null };
type CatalogResource = { id: string; name?: string; status?: string; updated_at?: string | null };
type CatalogEvent = { id: string; action?: string; outcome?: string; detail?: string; created_at?: string };
type RecentEvent = {
  id: string;
  kind?: string;
  action?: string;
  event_type?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

const HONESTY =
  'This overview reads account notifications, usage meters, catalog log/trace rows, and analytics sites. It is not a global PoP or CDN fleet.';

export function ObservabilityDesk({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById('obs-overview');
  const leaves = service ? leavesForService(service) : [];
  const known = leaves.some((item) => item.id === leaf);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [usage, setUsage] = useState<UsageRecord[]>([]);
  const [usageCount, setUsageCount] = useState(0);
  const [logResources, setLogResources] = useState<CatalogResource[]>([]);
  const [traceResources, setTraceResources] = useState<CatalogResource[]>([]);
  const [dashboardResources, setDashboardResources] = useState<CatalogResource[]>([]);
  const [logEvents, setLogEvents] = useState<CatalogEvent[]>([]);
  const [traceEvents, setTraceEvents] = useState<CatalogEvent[]>([]);
  const [recentLogs, setRecentLogs] = useState<RecentEvent[]>([]);
  const [analyticsNote, setAnalyticsNote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthSnapshotView>({
    live: null,
    ready: null,
    liveError: null,
    readyError: null,
  });
  const [workerMeters, setWorkerMeters] = useState<WorkerMetersView | null>(null);
  const [workerRows, setWorkerRows] = useState<WorkerMeterRow[]>([]);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const usageParams = new URLSearchParams({ days: days || '30' });
    if (query.trim()) usageParams.set('q', query.trim());
    setHealthLoading(true);
    try {
    const [noticeRes, siteRes, usageRes, logRes, traceRes, dashRes, logEventRes, traceEventRes, statusRes, liveRes, readyRes, workersRes] = await Promise.all([
      fetch('/api/portal/notifications/', { cache: 'no-store' }),
      fetch('/api/v1/analytics/sites/', { cache: 'no-store' }),
      fetch(`/api/portal/usage/explorer/?${usageParams.toString()}`, { cache: 'no-store' }),
      fetch('/api/portal/catalog/?kind=logs', { cache: 'no-store' }),
      fetch('/api/portal/catalog/?kind=traces', { cache: 'no-store' }),
      fetch('/api/portal/catalog/?kind=dashboards', { cache: 'no-store' }),
      fetch('/api/sync/recent/?kind=logs&limit=50', { cache: 'no-store' }),
      fetch('/api/sync/recent/?kind=traces&limit=50', { cache: 'no-store' }),
      fetch('/api/status/', { cache: 'no-store' }),
      fetch('/api/health/live/', { cache: 'no-store' }),
      fetch('/api/health/', { cache: 'no-store' }),
      fetch('/api/cloud/workers/', { cache: 'no-store' }),
    ]);
    const noticeJson = await noticeRes.json().catch(() => null);
    const siteJson = await siteRes.json().catch(() => null);
    const usageJson = await usageRes.json().catch(() => null);
    const logJson = await logRes.json().catch(() => null);
    const traceJson = await traceRes.json().catch(() => null);
    const dashJson = await dashRes.json().catch(() => null);
    const logEventJson = await logEventRes.json().catch(() => null);
    const traceEventJson = await traceEventRes.json().catch(() => null);
    const statusJson = await statusRes.json().catch(() => null);
    const liveJson = await liveRes.json().catch(() => null);
    const readyJson = await readyRes.json().catch(() => null);
    const workersJson = await workersRes.json().catch(() => null);

    const failures: string[] = [];
    if (!noticeRes.ok) failures.push(apiErrorMessage(noticeJson, 'Notifications could not be loaded.'));
    else {
      setNotifications((noticeJson?.data?.notifications || []) as NotificationRow[]);
      setUnread(Number(noticeJson?.data?.unreadCount || 0));
    }
    if (!siteRes.ok) {
      setSites([]);
      setAnalyticsNote(
        siteRes.status === 403
          ? 'Analytics sites open after the analytics entitlement is on this account.'
          : apiErrorMessage(siteJson, 'Analytics sites could not be loaded.'),
      );
    } else {
      setAnalyticsNote('');
      setSites((siteJson?.data?.sites || []) as SiteRow[]);
    }
    if (!usageRes.ok) failures.push(apiErrorMessage(usageJson, 'Usage rows could not be loaded.'));
    else {
      setUsage((usageJson?.data?.records || []) as UsageRecord[]);
      setUsageCount(Number(usageJson?.data?.record_count || 0));
    }
    if (!logRes.ok) {
      setLogResources([]);
      failures.push(apiErrorMessage(logJson, 'Log datasets could not be loaded.'));
    } else {
      setLogResources((logJson?.data?.resources || []) as CatalogResource[]);
    }
    if (!traceRes.ok) {
      setTraceResources([]);
      failures.push(apiErrorMessage(traceJson, 'Trace datasets could not be loaded.'));
    } else {
      setTraceResources((traceJson?.data?.resources || []) as CatalogResource[]);
    }
    if (!dashRes.ok) {
      setDashboardResources([]);
      failures.push(apiErrorMessage(dashJson, 'Dashboard records could not be loaded.'));
    } else {
      setDashboardResources((dashJson?.data?.resources || []) as CatalogResource[]);
    }
    setLogEvents(logEventRes.ok ? ((logEventJson?.data?.events || []) as CatalogEvent[]) : []);
    setTraceEvents(traceEventRes.ok ? ((traceEventJson?.data?.events || []) as CatalogEvent[]) : []);
    setRecentLogs([
      ...((logEventJson?.data?.events || []) as RecentEvent[]),
      ...((traceEventJson?.data?.events || []) as RecentEvent[]),
    ]);
    if (!statusRes.ok || !statusJson || !Array.isArray(statusJson.components)) {
      setStatusError(apiErrorMessage(statusJson, 'Live status probes could not be loaded.'));
    } else {
      setStatusError(null);
      setStatus(statusJson as StatusPayload);
    }
    setHealth({
      live: liveRes.ok && liveJson?.status ? String(liveJson.status) : null,
      ready: readyJson?.status ? String(readyJson.status) : null,
      liveError: liveRes.ok ? null : `Liveness probe failed (${liveRes.status})`,
      readyError: readyRes.ok || readyRes.status === 503 ? null : `Health probe failed (${readyRes.status})`,
    });
    if (workersRes.status === 401) {
      setWorkerMeters(null);
      setWorkerRows([]);
      setWorkerError('Sign in to read worker invocation counts from stored logs.');
    } else if (!workersRes.ok) {
      setWorkerMeters(null);
      setWorkerRows([]);
      setWorkerError(apiErrorMessage(workersJson, 'Worker invocation counts could not be loaded.'));
    } else {
      const payload = workersJson?.data || workersJson;
      setWorkerError(null);
      setWorkerMeters(parseWorkerMeters(payload));
      setWorkerRows(parseWorkerMeterRows(payload));
    }
    setError(failures.join(' '));
    } catch {
      setError('Observability reads could not be loaded.');
      setStatusError('Live status probes could not be loaded.');
    } finally {
      setHealthLoading(false);
      setLoading(false);
    }
  }, [days, query]);

  const { live } = useDeskSync({
    path: '/portal/hub/observability',
    onRemoteChange: () => void load({ silent: true }),
  });

  useEffect(() => {
    void load();
  }, [load]);

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter((row) =>
      [row.title, row.message, row.type, row.severity].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [notifications, search]);

  const usageSeries = useMemo(() => bucketSumsByDay(usage), [usage]);
  const alertSeries = useMemo(() => bucketCountsByDay(notifications), [notifications]);
  const logSeries = useMemo(() => bucketCountsByDay(recentLogs), [recentLogs]);

  async function markRead(id?: string) {
    setBusy(true);
    const res = await fetch('/api/portal/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id } : { all: true }),
    });
    setBusy(false);
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The notification was not updated.'));
      return;
    }
    await load({ silent: true });
  }

  if (leaf === 'logs') return <LogsConsole leaf="overview" />;
  if (leaf === 'traces') return <TracesConsole leaf="overview" />;
  if (leaf === 'dashboards') return <DashboardsConsole leaf="overview" />;

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the observability overview." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Observability overview"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/observability', label: 'Observability' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="Observability collector"
        detail="This overview reads stored notifications, usage meters, catalog rows, and analytics sites. It is not a live PoP fleet."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <ConsoleTabs
        items={[
          { href: '/portal/hub/observability', label: 'Overview', active: leaf === 'overview' },
          { href: '/portal/hub/observability/query', label: 'Query', active: leaf === 'query' },
          { href: '/portal/hub/observability/alerts', label: 'Alerts', active: leaf === 'alerts' },
          { href: '/portal/hub/observability/settings', label: 'Settings', active: leaf === 'settings' },
          { href: '/portal/hub/observability/logs', label: 'Logs' },
          { href: '/portal/hub/observability/traces', label: 'Traces' },
          { href: '/portal/hub/observability/dashboards', label: 'Dashboards' },
        ]}
      />
      <StatusBoard
        data={status}
        health={health}
        error={statusError}
        loading={healthLoading && !status}
        refreshing={healthLoading && Boolean(status)}
        onRefresh={() => void load()}
        variant="console"
      />
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Worker invocation meters</h2>
        <WorkerMetersPanel
          meters={workerMeters}
          workers={workerRows}
          loading={healthLoading}
          error={workerError}
          emptyHint="Empty stays empty until this account stores a worker and a /w/ invocation writes a log row."
        />
      </section>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Unread alerts" value={loading ? null : unread} />
        <HonestMeter label="Log datasets" value={loading ? null : logResources.length} />
        <HonestMeter label="Trace datasets" value={loading ? null : traceResources.length} />
        <HonestMeter label="Dashboards" value={loading ? null : dashboardResources.length} />
        <HonestMeter label="Usage rows" value={loading ? null : usageCount} />
        <HonestMeter label="Live tail" value={null} unavailable="Unavailable" />
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Unread alerts', value: loading ? 'Unavailable' : unread, tone: unread ? 'warn' : 'good' },
          { label: 'Log datasets', value: loading ? 'Unavailable' : logResources.length },
          { label: 'Trace datasets', value: loading ? 'Unavailable' : traceResources.length },
          { label: 'Usage rows', value: loading ? 'Unavailable' : usageCount },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      <p className="text-xs text-text-muted-v4">
        Charts use stored usage, alerts, and catalog events only.{' '}
        <Link href="/portal/hub/observability/logs" className="text-signal">Logs</Link>
        {' · '}
        <Link href="/portal/hub/observability/traces" className="text-signal">Traces</Link>
        {' · '}
        <Link href="/portal/hub/observability/dashboards" className="text-signal">Dashboards</Link>
        {' · '}
        <Link href="/portal/analytics" className="text-signal">Analytics</Link>
        {' · '}
        <Link href="/portal/notifications" className="text-signal">Alerts</Link>
        {' · '}
        <Link href="/portal/usage" className="text-signal">Usage</Link>
      </p>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {analyticsNote ? <p className="text-sm text-text-secondary-v4">{analyticsNote}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading observability reads…</p> : null}

      {leaf === 'query' ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void load();
          }}
        >
          <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Search usage rows">
            <input
              value={days}
              onChange={(event) => setDays(event.target.value)}
              className="h-8 w-20 rounded border border-hairline bg-background px-2 text-sm"
              aria-label="Days"
            />
            <ConsoleBtn variant="primary" type="submit" disabled={loading}>
              Run query
            </ConsoleBtn>
          </ConsoleToolbar>
        </form>
      ) : (
        <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter alerts" />
      )}

      {leaf === 'settings' ? (
        <div className="rounded border border-hairline p-4 text-sm text-text-secondary-v4 space-y-2">
          <p>Alert delivery settings stay on the notifications desk. This overview does not store a separate observability config.</p>
          <Link href="/portal/notifications" className="text-signal">Open notification settings</Link>
        </div>
      ) : null}

      {!loading && (leaf === 'overview' || leaf === 'query') ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <DeskBarChart
            title="Usage quantity by day"
            points={usageSeries}
            emptyHint="Empty stays empty until a meter writer records usage."
          />
          <DeskBarChart
            title="Alerts by day"
            points={alertSeries}
            emptyHint="Empty stays empty until a notification is recorded."
          />
          <DeskBarChart
            title="Log and trace events by day"
            points={logSeries}
            emptyHint="Empty stays empty until a logs or traces desk writes an event."
          />
        </div>
      ) : null}

      {(leaf === 'overview' || leaf === 'alerts') && !loading ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Account alerts</h2>
            {filteredNotices.length > 0 ? (
              <ConsoleBtn onClick={() => void markRead()} disabled={busy}>Mark all read</ConsoleBtn>
            ) : null}
          </div>
          {filteredNotices.length === 0 ? (
            <ConsoleEmpty title="No alerts" hint="Empty stays empty until a notification is recorded." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Alert</th>
                    <th>Severity</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNotices.slice(0, leaf === 'alerts' ? 50 : 8).map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap">{row.created_at || '—'}</td>
                      <td>
                        {row.href ? <Link href={row.href} className="row-link">{row.title || row.type || 'Alert'}</Link> : (row.title || row.type || 'Alert')}
                        <span className="block text-xs text-text-muted-v4">{row.message}</span>
                      </td>
                      <td>{row.severity || '—'}</td>
                      <td>
                        {row.read ? 'read' : (
                          <button type="button" className="text-signal" disabled={busy} onClick={() => void markRead(row.id)}>
                            Mark read
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'query') && !loading ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Logs</h2>
          {logResources.length === 0 && logEvents.length === 0 ? (
            <ConsoleEmpty title="No log rows" hint="Empty stays empty until the logs desk stores a dataset or event." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Dataset / event</th>
                    <th>Status</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {logResources.map((row) => (
                    <tr key={`log-res-${row.id}`}>
                      <td>
                        <Link href="/portal/hub/observability/logs" className="row-link">{row.name || row.id}</Link>
                      </td>
                      <td>{row.status || 'recorded'}</td>
                      <td>{row.updated_at || '—'}</td>
                    </tr>
                  ))}
                  {logEvents.map((row) => (
                    <tr key={`log-ev-${row.id}`}>
                      <td>{row.action || 'log'}{row.detail ? ` · ${row.detail}` : ''}</td>
                      <td>{row.outcome || '—'}</td>
                      <td>{row.created_at || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className="text-sm font-semibold">Traces</h2>
          {traceResources.length === 0 && traceEvents.length === 0 ? (
            <ConsoleEmpty title="No trace rows" hint="Empty stays empty until the traces desk stores a dataset or event." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Dataset / event</th>
                    <th>Status</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {traceResources.map((row) => (
                    <tr key={`trace-res-${row.id}`}>
                      <td>
                        <Link href="/portal/hub/observability/traces" className="row-link">{row.name || row.id}</Link>
                      </td>
                      <td>{row.status || 'recorded'}</td>
                      <td>{row.updated_at || '—'}</td>
                    </tr>
                  ))}
                  {traceEvents.map((row) => (
                    <tr key={`trace-ev-${row.id}`}>
                      <td>{row.action || 'trace'}{row.detail ? ` · ${row.detail}` : ''}</td>
                      <td>{row.outcome || '—'}</td>
                      <td>{row.created_at || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className="text-sm font-semibold">Dashboards</h2>
          {dashboardResources.length === 0 ? (
            <ConsoleEmpty title="No dashboard rows" hint="Empty stays empty until the dashboards desk stores a view." />
          ) : (
            dashboardResources.map((row) => (
              <div key={row.id} className="rounded border border-hairline p-3 text-sm">
                <Link href="/portal/hub/observability/dashboards" className="text-signal">{row.name || row.id}</Link>
                <span className="block text-xs text-text-muted-v4">{row.status || 'recorded'}</span>
              </div>
            ))
          )}
          <h2 className="text-sm font-semibold">Analytics sites</h2>
          {sites.length === 0 ? (
            <ConsoleEmpty title="No analytics sites" hint="Empty stays empty until an entitled account creates a site." />
          ) : (
            sites.map((site) => (
              <div key={site.id} className="rounded border border-hairline p-3 text-sm">
                {site.name || site.id}
                <span className="block text-xs text-text-muted-v4">{site.domain || 'domain not saved'}</span>
              </div>
            ))
          )}
          <h2 className="text-sm font-semibold pt-2">Usage rows</h2>
          {usage.length === 0 ? (
            <ConsoleEmpty title="No usage rows" hint="Empty stays empty until a meter writer records usage." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.slice(0, 20).map((row) => (
                    <tr key={row.id}>
                      <td>{row.product_type || 'usage'}</td>
                      <td>{row.quantity ?? 0} {row.unit || ''}</td>
                      <td>{row.created_at || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
