'use client';

import type { ReactNode } from 'react';

type FilterOption = { value: string; label: string };

export function AdminListToolbar({
  query,
  onQuery,
  status,
  onStatus,
  statuses,
  extra,
  onClear,
  resultCount,
}: {
  query: string;
  onQuery: (value: string) => void;
  status?: string;
  onStatus?: (value: string) => void;
  statuses?: FilterOption[];
  extra?: ReactNode;
  onClear: () => void;
  resultCount?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 admin-list-toolbar">
      <input
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search"
        className="min-w-[220px] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
      {statuses && onStatus ? (
        <select
          value={status || 'all'}
          onChange={(e) => onStatus(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        >
          {statuses.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}
      {extra}
      <button type="button" className="rounded-md border border-border px-3 py-2 text-xs" onClick={onClear}>
        Clear all
      </button>
      {resultCount != null ? <span className="text-xs text-muted-foreground">{resultCount} shown</span> : null}
    </div>
  );
}
