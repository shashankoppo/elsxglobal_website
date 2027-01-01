'use client';

import type { ReactNode } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty } from '@/components/console/ConsoleKit';
import type { DeskContract } from '@/lib/portal/desk-contract';

export function LeafLoadingPanel({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="space-y-3 rounded border border-hairline p-4" role="status" aria-live="polite">
      <p className="text-sm font-medium text-text-primary-v4">Loading {label}</p>
      <p className="text-xs text-text-muted-v4">
        {hint || 'Desk tabs and this page stay available. Records appear here after the list request finishes.'}
      </p>
      <div className="space-y-2" aria-hidden>
        <div className="h-8 rounded bg-muted/50" />
        <div className="h-8 rounded bg-muted/40" />
        <div className="h-8 rounded bg-muted/30" />
      </div>
    </div>
  );
}

export function LeafErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-2 rounded border border-bad/40 bg-bad/5 p-4" role="alert">
      <p className="text-sm font-medium text-bad">{message}</p>
      <p className="text-xs text-text-muted-v4">The desk stayed on this leaf. Retry the list request or switch tabs.</p>
      <ConsoleBtn onClick={onRetry}>Retry</ConsoleBtn>
    </div>
  );
}

export function LeafShell({
  contract,
  leaf,
  live,
  loading,
  refreshing = false,
  error,
  notice,
  honesty,
  metrics,
  hasData,
  onRefresh,
  children,
}: {
  contract: DeskContract;
  leaf: string;
  live: boolean;
  loading: boolean;
  refreshing?: boolean;
  error: string | null;
  notice?: string | null;
  honesty: string;
  metrics?: Array<{ label: string; value: string | number; tone?: 'default' | 'good' | 'warn' | 'bad' | 'signal' }>;
  hasData?: boolean;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const leafDef = contract.leaves.find((item) => item.id === leaf);
  const knownLeaf = Boolean(leafDef) || leaf === 'overview';
  const initialLoading = loading && hasData !== true;
  const showChildren = knownLeaf && !initialLoading && !(error && hasData === false);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={`${contract.label} · ${leafDef?.label || leaf}`}
        description={contract.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: contract.href, label: contract.label },
          { label: leafDef?.label || leaf },
        ]}
        metrics={metrics}
        actions={
          <ConsoleBtn onClick={onRefresh} disabled={loading || refreshing}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </ConsoleBtn>
        }
      />
      {honesty ? (
        <ConsoleDisclosure title="About this leaf">
          <p className="text-xs text-text-muted-v4">{honesty}</p>
          <p className="text-xs text-text-muted-v4">
            Live sync {live ? 'connected' : 'reconnecting'} · API {contract.api.mode}: {contract.api.list}
          </p>
        </ConsoleDisclosure>
      ) : null}
      {error ? <LeafErrorPanel message={error} onRetry={onRefresh} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {refreshing && !initialLoading ? (
        <p className="text-xs text-text-muted-v4" role="status">
          Refreshing {contract.label}…
        </p>
      ) : null}
      {!knownLeaf ? (
        <ConsoleEmpty
          title="Unknown leaf"
          hint={`That sub-page is not on ${contract.label}. Use the desk tabs to open a listed leaf.`}
        />
      ) : null}
      {knownLeaf && initialLoading ? <LeafLoadingPanel label={`${contract.label} · ${leafDef?.label || leaf}`} /> : null}
      {showChildren ? children : null}
    </div>
  );
}

export function LeafTable({
  columns,
  rows,
  emptyTitle,
  emptyHint,
  emptyAction,
}: {
  columns: string[];
  rows: Array<{ id: string; cells: ReactNode[] }>;
  emptyTitle: string;
  emptyHint: string;
  emptyAction?: ReactNode;
}) {
  if (rows.length === 0) {
    return <ConsoleEmpty title={emptyTitle} hint={emptyHint} action={emptyAction} />;
  }
  return (
    <div className="min-w-0 overflow-x-auto rounded border border-hairline">
      <table className="w-full min-w-0 table-fixed text-left text-sm">
        <thead className="border-b border-hairline text-xs text-text-muted-v4">
          <tr>
            {columns.map((column) => (
              <th key={column} className="px-3 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-hairline last:border-0">
              {row.cells.map((cell, index) => (
                <td key={`${row.id}-${index}`} className="px-3 py-2 align-top break-words [overflow-wrap:anywhere]">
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

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1 text-xs text-text-muted-v4">
      <span>{label}</span>
      {children}
    </label>
  );
}

export const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';
export const areaClass = 'min-h-[8rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm text-text-primary-v4';
export const selectClass = inputClass;

export function Unsupported({ title, hint }: { title: string; hint: string }) {
  return <ConsoleEmpty title={title} hint={hint} />;
}
