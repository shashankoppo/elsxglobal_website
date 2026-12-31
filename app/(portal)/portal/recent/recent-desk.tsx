'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { bucketCountsByDay } from '@/lib/portal/desk-series';
import { recentEventActor, recentEventHref } from '@/lib/portal/recent-links';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'recent';

type EventRow = {
  id: string;
  channel?: string;
  event_type?: string;
  kind?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  record_id?: string;
  resource_id?: string;
  user_id?: string;
  actor_user_id?: string;
  actor?: string;
  created_at?: string;
};

const HONESTY = 'Recent is an event read. Empty stays empty until a desk writes.';

export function RecentDesk({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById('recent');
  const leaves = service ? leavesForService(service) : [];
  const known = leaves.some((item) => item.id === leaf);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [kind, setKind] = useState('');
  const [outcome, setOutcome] = useState('');
  const [limit, setLimit] = useState('50');

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const params = new URLSearchParams();
    const parsedLimit = Number(limit);
    if (Number.isFinite(parsedLimit)) params.set('limit', String(parsedLimit));
    if (channel.trim()) params.set('channel', channel.trim());
    if (kind.trim()) params.set('kind', kind.trim());
    const res = await fetch(`/api/sync/recent?${params.toString()}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setEvents([]);
      setError(apiErrorMessage(json, 'Recent events could not be loaded.'));
      setLoading(false);
      return;
    }
    setError('');
    setEvents((json?.data?.events || []) as EventRow[]);
    setLoading(false);
  }, [channel, kind, limit]);

  const { live } = useDeskSync({ path: '/portal/recent', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const wantedOutcome = outcome.trim().toLowerCase();
    const rows = leaf === 'records'
      ? events.filter((event) => Boolean(event.kind || event.record_id || event.resource_id || event.action))
      : events;
    return rows.filter((event) => {
      if (wantedOutcome && String(event.outcome || '').toLowerCase() !== wantedOutcome) return false;
      if (!q) return true;
      return [event.event_type, event.action, event.channel, event.kind, event.outcome, event.detail, event.record_id, event.resource_id, recentEventActor(event)]
        .some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [events, leaf, outcome, search]);

  const series = useMemo(
    () =>
      bucketCountsByDay(filtered, {
        failed: (row) => /fail|error|deny/i.test(String(row.outcome || '')),
      }),
    [filtered],
  );

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the Recent desk. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Recent"
        description={`Latest desk writes and live sync events on this account. ${HONESTY}`}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Recent' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={!error}
        provider="Recent events"
        detail="Recent is an event read. Empty stays empty until a desk writes."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <HonestMeter label="Events" value={loading || error ? null : events.length} />
        <HonestMeter label="Shown" value={loading || error ? null : filtered.length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Events', value: events.length },
          { label: 'Shown', value: filtered.length },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter loaded events">
          <input
            value={channel}
            onChange={(event) => setChannel(event.target.value)}
            placeholder="channel"
            className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            aria-label="Channel"
          />
          <input
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            placeholder="kind"
            className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            aria-label="Kind"
          />
          <select
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
            className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            aria-label="Outcome"
          >
            <option value="">Any outcome</option>
            <option value="info">info</option>
            <option value="ok">ok</option>
            <option value="error">error</option>
          </select>
          <input
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            placeholder="limit"
            className="h-8 w-20 rounded border border-hairline bg-background px-2 text-sm"
            aria-label="Limit"
          />
          <ConsoleBtn variant="primary" type="submit" disabled={loading}>
            Apply filters
          </ConsoleBtn>
        </ConsoleToolbar>
      </form>
      {leaf === 'settings' ? (
        <p className="text-sm text-text-secondary-v4">
          Filters apply to GET /api/sync/recent. Channel matches bus events. Kind matches catalog events. This desk does not write events.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading recent events…</p> : null}
      {!loading && !error ? (
        <DeskBarChart
          title="Events by day"
          points={series}
          emptyHint="Empty stays empty until a desk writes a dated event."
        />
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <ConsoleEmpty title="No recent events" hint="Empty stays empty until a desk writes a change." />
      ) : null}
      {!loading && !error && filtered.length > 0 ? (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Desk</th>
                <th>Actor</th>
                <th>Outcome</th>
                <th>Record</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((event) => {
                const href = recentEventHref(event);
                const label = event.event_type || event.action || 'event';
                const desk = event.channel || event.kind || 'account';
                return (
                  <tr key={`${event.channel || event.kind || 'event'}-${event.id}`}>
                    <td className="whitespace-nowrap">{event.created_at || '—'}</td>
                    <td>
                      {href ? <Link href={href} className="row-link">{label}</Link> : label}
                      {event.detail ? <span className="block text-xs text-text-muted-v4">{event.detail}</span> : null}
                    </td>
                    <td>{href ? <Link href={href} className="row-link">{desk}</Link> : desk}</td>
                    <td className="font-mono text-xs">{recentEventActor(event)}</td>
                    <td>{event.outcome || '—'}</td>
                    <td className="font-mono text-xs">
                      {href && (event.record_id || event.resource_id) ? (
                        <Link href={href} className="row-link">{event.record_id || event.resource_id}</Link>
                      ) : (
                        event.record_id || event.resource_id || '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
