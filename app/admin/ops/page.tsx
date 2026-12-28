'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

type OpsSnapshot = {
  health?: Record<string, unknown>;
  cron?: Array<{ id: string; schedule: string; path: string; purpose: string }>;
  bus?: { recent?: number; lastEventAt?: string | null };
  queue?: { queued?: number; failed?: number };
};

export default function OpsManagementPage() {
  const [snap, setSnap] = useState<OpsSnapshot | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await adminFetch('ops-health-dashboard');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Ops dashboard could not be loaded');
      return;
    }
    setError('');
    setSnap(json as OpsSnapshot);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const db = (snap?.health?.database || {}) as Record<string, unknown>;

  return (
    <div className="space-y-4 admin-page-enter">
      <ConsolePageHeader
        title="Operational management"
        description="Live health for database, API, bus, and job queue, plus the host cron jobs this platform expects. Destructive bulk work stays on each desk and is master-gated."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Ops' }]}
      />
      {error ? <p className="text-sm text-red-400">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></p> : null}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-border p-4 admin-kpi"><p className="text-xs text-muted-foreground">Database</p><p className="text-lg font-semibold kpi-count">{String(db.status || 'unknown')}</p></div>
        <div className="rounded-lg border border-border p-4 admin-kpi"><p className="text-xs text-muted-foreground">API / schema</p><p className="text-lg font-semibold kpi-count">{String((snap?.health as { status?: string } | undefined)?.status || 'unknown')}</p></div>
        <div className="rounded-lg border border-border p-4 admin-kpi"><p className="text-xs text-muted-foreground">Bus events (recent)</p><p className="text-lg font-semibold kpi-count">{snap?.bus?.recent ?? 0}</p></div>
        <div className="rounded-lg border border-border p-4 admin-kpi"><p className="text-xs text-muted-foreground">Queue queued / failed</p><p className="text-lg font-semibold kpi-count">{snap?.queue?.queued ?? 0} / {snap?.queue?.failed ?? 0}</p></div>
      </div>
      <section className="rounded-lg border border-border p-4">
        <h2 className="text-sm font-semibold mb-2">Scheduled tasks</h2>
        <ul className="text-sm space-y-2">
          {(snap?.cron || []).map((job) => (
            <li key={job.id} className="admin-row-enter">
              <span className="font-mono text-xs">{job.schedule}</span> · {job.path} — {job.purpose}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
