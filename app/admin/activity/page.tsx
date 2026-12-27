'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, RefreshCw, ScrollText } from 'lucide-react';

type ActivityRow = {
  id: string;
  admin_email?: string | null;
  type?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | null;
};

export default function AdminActivityPage() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await adminFetch('get-activity-log', {
      limit: 100,
      ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Failed to load activity log');
      setRows([]);
    } else {
      setRows(body.data || []);
    }
    setLoading(false);
  }, [typeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const types = Array.from(
    new Set(rows.map((r) => r.type).filter(Boolean) as string[])
  ).sort();
  const visible = rows.filter((row) => {
    const hay = `${row.admin_email || ''} ${row.type || ''} ${row.description || ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-primary" />
            Ops Activity Log
          </h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Audit trail for suspend, exceptional refunds, approve, provision, and other admin actions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, type, or description"
            className="text-[13px] rounded-md border border-border bg-background px-2 py-1.5"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-[13px] rounded-md border border-border bg-background px-2 py-1.5"
          >
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            {!types.includes('user_suspend') && <option value="user_suspend">user_suspend</option>}
            {!types.includes('order_refund') && <option value="order_refund">order_refund</option>}
            {!types.includes('order_approve') && <option value="order_approve">order_approve</option>}
          </select>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-[13px] hover:bg-muted"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center text-[13px] text-muted-foreground">
          No activity recorded yet. Suspend, refund, and approve actions will appear here.
        </div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden bg-background">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Actor</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Description</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id} className="border-b border-border/30 last:border-0 hover:bg-muted/10">
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                    {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-2.5">{row.admin_email || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">
                      {row.type || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <p>{row.description || '—'}</p>
                    {row.metadata && Object.keys(row.metadata).length > 0 && (
                      <p className="text-[10px] text-muted-foreground font-mono truncate max-w-xl">
                        {JSON.stringify(row.metadata)}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
