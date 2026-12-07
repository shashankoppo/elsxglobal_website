'use client';

import { useEffect, useState } from 'react';
import { PanelCard } from '@/components/ui/panel-card';
import { CheckCircle2, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { CONTACT } from '@/lib/contact';

type ProbeStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

interface ProbeResult {
  id: string;
  name: string;
  status: ProbeStatus;
  latencyMs: number | null;
  detail: string;
  live: boolean;
}

interface StatusPayload {
  overall: ProbeStatus;
  checkedAt: string;
  provenance: string;
  slaTarget: string;
  components: ProbeResult[];
  notes: string[];
}

function statusColor(status: ProbeStatus) {
  if (status === 'operational') return 'bg-green-500';
  if (status === 'degraded') return 'bg-amber-500';
  if (status === 'outage') return 'bg-red-500';
  return 'bg-zinc-400';
}

function statusLabel(status: ProbeStatus) {
  if (status === 'operational') return 'All Systems Operational';
  if (status === 'degraded') return 'Degraded Performance';
  if (status === 'outage') return 'Service Disruption';
  return 'Status Unknown';
}

export default function StatusPage() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Status probe failed (${res.status})`);
      const json = (await res.json()) as StatusPayload;
      setData(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to load live status');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  const overall = data?.overall ?? 'unknown';

  return (
    <div className="v4-page">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-start justify-between gap-4 mb-8">
          <h1 className="text-4xl font-bold text-text-primary-v4">Platform Status</h1>
          <button
            type="button"
            onClick={load}
            className="v4-btn-secondary py-2 px-3 text-sm inline-flex items-center gap-2"
            disabled={loading}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Refresh
          </button>
        </div>

        <div className="mb-6 rounded-lg border border-hairline bg-ink-surface px-4 py-3 text-sm text-text-secondary-v4">
          <strong className="text-text-primary-v4">Live probes.</strong> Component health is measured from this
          deployment. SLA target: {data?.slaTarget ?? '99.9%'}. No fabricated 90-day uptime charts.
        </div>

        <div
          className={`p-6 rounded-lg flex items-center gap-4 mb-12 ${
            overall === 'operational'
              ? 'bg-green-500/10 border border-green-500/30'
              : overall === 'degraded'
                ? 'bg-amber-500/10 border border-amber-500/30'
                : 'bg-red-500/10 border border-red-500/30'
          }`}
        >
          {overall === 'operational' ? (
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          ) : (
            <AlertTriangle className="w-8 h-8 text-amber-500" />
          )}
          <div>
            <div
              className={`text-xl font-bold ${
                overall === 'operational'
                  ? 'text-green-500'
                  : overall === 'outage'
                    ? 'text-red-500'
                    : 'text-amber-500'
              }`}
            >
              {statusLabel(overall)}
            </div>
            <div className="text-sm text-text-muted-v4 mt-1">
              {data?.checkedAt ? `Checked ${new Date(data.checkedAt).toLocaleString()}` : 'Checking…'}
              {data?.provenance === 'live' ? ' · provenance: live' : ''}
            </div>
          </div>
        </div>

        {error && (
          <PanelCard className="p-4 mb-8 border border-red-500/30 text-sm text-red-400">{error}</PanelCard>
        )}

        <div className="bg-ink rounded-lg border border-hairline overflow-hidden mb-12">
          <div className="grid grid-cols-12 gap-4 p-4 bg-ink-surface text-sm font-medium text-text-muted-v4 border-b border-hairline">
            <div className="col-span-5">Component</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2 text-right">Latency</div>
            <div className="col-span-3 text-right">Detail</div>
          </div>
          <div className="divide-y divide-hairline">
            {(data?.components ?? []).map((component) => (
              <div key={component.id} className="grid grid-cols-12 gap-4 p-4 items-center">
                <div className="col-span-5 text-text-primary-v4 font-medium">{component.name}</div>
                <div className="col-span-2 flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${statusColor(component.status)}`} />
                  <span className="text-sm text-text-secondary-v4 capitalize">{component.status}</span>
                </div>
                <div className="col-span-2 text-right text-sm text-text-secondary-v4">
                  {component.latencyMs != null ? `${component.latencyMs} ms` : '—'}
                </div>
                <div className="col-span-3 text-right text-sm text-text-muted-v4 truncate">{component.detail}</div>
              </div>
            ))}
            {!data && loading && (
              <div className="p-8 text-center text-sm text-text-muted-v4 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Running live probes…
              </div>
            )}
          </div>
        </div>

        <PanelCard className="p-6 mb-12">
          <h2 className="text-lg font-semibold text-text-primary-v4 mb-3">Notes</h2>
          <ul className="space-y-2 text-sm text-text-secondary-v4 list-disc pl-5">
            {(data?.notes ?? []).map((note) => (
              <li key={note}>{note}</li>
            ))}
            <li>
              Incident updates: {CONTACT.email.support} · {CONTACT.phone.primary}
            </li>
          </ul>
        </PanelCard>
      </div>
    </div>
  );
}
