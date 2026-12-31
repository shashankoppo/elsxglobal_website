'use client';

import type { ReactNode } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

export const catalogInputClass =
  'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';
export const catalogAreaClass =
  'min-h-[5.5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm text-text-primary-v4';

export function activeCatalogLeaf(kind: string, leaf: string | undefined, pathname: string) {
  const path = (pathname || `/portal/desk/${kind}`).replace(/\/+$/, '');
  const tail = path.split('/').pop() || kind;
  return leaf || (tail === kind ? 'overview' : tail);
}

export function CatalogDeskFrame({
  kind,
  leaf,
  title,
  description,
  groupHref,
  groupLabel,
  honesty,
  provider,
  providerDetail,
  meters,
  live,
  loading,
  refreshing,
  hasData,
  error,
  notice,
  busy,
  onRefresh,
  children,
}: {
  kind: string;
  leaf: string;
  title: string;
  description: string;
  groupHref: string;
  groupLabel: string;
  honesty: string;
  provider: string;
  providerDetail: string;
  meters: Array<{ label: string; value: string | number | null }>;
  live: boolean;
  loading: boolean;
  refreshing: boolean;
  hasData: boolean;
  error: string | null;
  notice: string | null;
  busy?: boolean;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const service = catalogServiceById(kind);
  const leaves = service ? leavesForService(service) : [];
  const known = leaves.some((item) => item.id === leaf) || leaf === 'overview';
  const initialLoading = loading && !hasData;
  const showChildren = known && !initialLoading && !(error && !hasData);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={title}
        description={description}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: groupHref, label: groupLabel },
          { label: leaves.find((item) => item.id === leaf)?.label || title },
        ]}
        actions={
          <ConsoleBtn onClick={onRefresh} disabled={loading || refreshing || busy}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner connected={false} provider={provider} detail={providerDetail} />
      {honesty ? <p className="text-xs text-text-muted-v4">{honesty}</p> : null}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {meters.map((meter) => (
          <HonestMeter key={meter.label} label={meter.label} value={initialLoading ? null : meter.value} />
        ))}
      </div>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === leaf }))} />
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind={kind}
      </p>
      {error ? <LeafErrorPanel message={error} onRetry={onRefresh} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {refreshing && hasData ? (
        <p className="text-xs text-text-muted-v4" role="status">
          Refreshing {title}…
        </p>
      ) : null}
      {!known ? (
        <ConsoleEmpty title="Unknown leaf" hint={`That sub-page is not on ${title}. Use the desk tabs to open a listed leaf.`} />
      ) : null}
      {known && initialLoading ? <LeafLoadingPanel label={`${title} · ${leaves.find((item) => item.id === leaf)?.label || leaf}`} /> : null}
      {showChildren ? children : null}
    </div>
  );
}

export function CatalogRecordTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: Array<{ id: string; selected?: boolean; cells: ReactNode[] }>;
}) {
  return (
    <div className="overflow-x-auto rounded border border-hairline">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-text-muted-v4">
          <tr>
            {columns.map((column) => (
              <th key={column} className="p-2">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={`border-t border-hairline ${row.selected ? 'bg-ink-surface' : ''}`}>
              {row.cells.map((cell, index) => (
                <td key={`${row.id}-${index}`} className="p-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CatalogEventList({
  events,
  emptyTitle,
  emptyHint,
}: {
  events: Array<{ id?: string; action?: string; outcome?: string; detail?: string; created_at?: string }>;
  emptyTitle: string;
  emptyHint: string;
}) {
  if (events.length === 0) return <ConsoleEmpty title={emptyTitle} hint={emptyHint} />;
  return (
    <div className="space-y-2">
      {events.map((event, index) => (
        <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
          {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
          <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
        </div>
      ))}
    </div>
  );
}

export { ConsoleBtn, ConsoleEmpty, ConsoleToolbar };
