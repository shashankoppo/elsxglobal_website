'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Row = {
  id: string;
  name: string;
  family: string;
  status: string;
  capabilities: Record<string, boolean>;
  health: { ok: boolean; detail: string; checkedAt: string };
};

export default function AdminConnectorsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/platform/connectors?health=1');
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.error?.message || json?.error || 'Failed to load connector matrix');
        setRows([]);
      } else {
        setRows(json.data?.connectors || json.connectors || []);
        setErr('');
      }
    } catch {
      setErr('Failed to load connector matrix');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const deskConnectors = useAutoDesk(rows, 'connectors', { source: rows });
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary-v4">Universal Connector Registry</h1>
          <p className="text-xs text-text-secondary-v4 mt-1">
            Live STATUS from the registry. Later/partner slots are not product claims.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs border border-hairline rounded px-3 py-1.5 hover:bg-ink-surface"
          >
            Refresh health
          </button>
          <Link
            href="/admin/billing/?tab=resellers"
            className="text-xs text-signal border border-hairline rounded px-3 py-1.5 hover:bg-ink-surface"
          >
            Open resellers in Billing →
          </Link>
        </div>
      </div>

      {loading && <p className="text-sm text-text-muted-v4">Loading health…</p>}
      {err && <p className="text-sm text-rose-400">{err}</p>}

      <div className="rounded-lg border border-hairline overflow-x-auto">
        <AutoToolbar desk={deskConnectors} />
        <table className="w-full text-left text-xs">
          <thead className="bg-ink-surface text-text-muted-v4 border-b border-hairline">
            <tr>
              <th className="px-3 py-2">Connector</th>
              <th className="px-3 py-2">Family</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Health</th>
              <th className="px-3 py-2">Capabilities</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {deskConnectors.visible.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2">
                  <div className="font-semibold text-text-primary-v4">{r.name}</div>
                  <div className="font-mono text-[10px] text-text-muted-v4">{r.id}</div>
                </td>
                <td className="px-3 py-2 font-mono">{r.family}</td>
                <td className="px-3 py-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      r.status === 'real'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : r.status === 'partial'
                          ? 'bg-amber-500/10 text-amber-400'
                          : 'bg-muted/30 text-muted-foreground'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <span className={r.health?.ok ? 'text-emerald-400' : 'text-rose-400'}>
                    {r.health?.ok ? 'ok' : 'down/stub'}
                  </span>
                  <div className="text-[10px] text-text-muted-v4 max-w-xs">{r.health?.detail}</div>
                </td>
                <td className="px-3 py-2 font-mono text-[10px] text-text-muted-v4">
                  {Object.entries(r.capabilities || {})
                    .filter(([, v]) => v)
                    .map(([k]) => k.replace(/^supports/, ''))
                    .join(', ') || '—'}
                </td>
              </tr>
            ))}
            {!loading && !rows.length && (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-text-muted-v4">
                  No connectors returned. Check auth and /api/platform/connectors.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <DeskPager desk={deskConnectors} />
      </div>
    </div>
  );
}
