'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import type { DeskContract } from '@/lib/portal/desk-contract';

export function LeafShell({
  contract,
  leaf,
  live,
  loading,
  error,
  notice,
  honesty,
  metrics,
  onRefresh,
  children,
}: {
  contract: DeskContract;
  leaf: string;
  live: boolean;
  loading: boolean;
  error: string | null;
  notice?: string | null;
  honesty: string;
  metrics?: Array<{ label: string; value: string | number; tone?: 'default' | 'good' | 'warn' | 'bad' | 'signal' }>;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const leafDef = contract.leaves.find((item) => item.id === leaf);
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
          <div className="flex flex-wrap gap-2">
            <Link href={contract.href} className="console-btn">
              Open {contract.label} overview
            </Link>
            <ConsoleBtn onClick={onRefresh} disabled={loading}>
              Refresh
            </ConsoleBtn>
          </div>
        }
      />
      {contract.existingDesk ? null : (
        <ConsoleTabs
          items={contract.leaves.map((item) => ({
            href: item.href,
            label: item.label,
            active: item.id === leaf,
          }))}
        />
      )}
      {honesty ? (
        <ConsoleDisclosure title="About this leaf">
          <p className="text-xs text-text-muted-v4">{honesty}</p>
          <p className="text-xs text-text-muted-v4">
            Live sync {live ? 'connected' : 'reconnecting'} · API {contract.api.mode}: {contract.api.list}
          </p>
        </ConsoleDisclosure>
      ) : null}
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading {contract.label}…</p> : null}
      {!loading ? children : null}
    </div>
  );
}

export function LeafTable({
  columns,
  rows,
  emptyTitle,
  emptyHint,
}: {
  columns: string[];
  rows: Array<{ id: string; cells: ReactNode[] }>;
  emptyTitle: string;
  emptyHint: string;
}) {
  if (rows.length === 0) {
    return <ConsoleEmpty title={emptyTitle} hint={emptyHint} />;
  }
  return (
    <div className="overflow-x-auto rounded border border-hairline">
      <table className="w-full text-left text-sm">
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
                <td key={`${row.id}-${index}`} className="px-3 py-2 align-top">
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
