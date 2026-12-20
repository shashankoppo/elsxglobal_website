'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../layout-client';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';

export default function AdminSecurityPage() {
  const context = useAdmin();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setNote('');
    try {
      const r2 = await fetch('/api/cloud/security', { credentials: 'include' });
      if (r2.ok) {
        const data = await r2.json();
        const payload = data?.data || data || {};
        const rules = payload.firewallRules || payload.rules || [];
        setRows(Array.isArray(rules) ? rules : []);
        setTelemetry(payload.telemetry || null);
        setNote(
          'Showing firewallRules for the signed-in staff account tenant_id — not a fleet-wide edge WAF dump.'
        );
      } else {
        setRows([]);
        setNote('Security API returned an error for this session.');
      }
    } catch {
      setRows([]);
      setNote('Could not load security rules.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!context) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold">Security rules</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Account-level rule dump from the control plane API — not a live edge WAF console. Empty means no
            rules are stored. Hit counts are never fabricated.
          </p>
          {note && <p className="text-[11px] text-muted-foreground mt-1">{note}</p>}
          {telemetry && (
            <p className="text-[11px] font-mono text-muted-foreground mt-1">
              rules={telemetry.rules ?? '—'} · enabled={telemetry.enabledRules ?? '—'} · events=
              {telemetry.recordedEvents ?? '—'}
            </p>
          )}
        </div>
        <button onClick={load} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted text-[13px]">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center">
          <ShieldAlert className="h-8 w-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-[13px] text-muted-foreground">No security rules in the control plane yet.</p>
        </div>
      ) : (
        <pre className="text-[11px] font-mono bg-muted/20 border rounded-md p-3 overflow-auto max-h-[560px]">
          {JSON.stringify(rows, null, 2)}
        </pre>
      )}
    </div>
  );
}
