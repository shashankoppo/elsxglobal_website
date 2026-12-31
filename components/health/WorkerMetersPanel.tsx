'use client';

import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';

export type WorkerMeterRow = {
  id: string;
  name: string;
  requests24h: number | null;
  latencyMs: number | null;
  errorRate: number | null;
};

export type WorkerMetersView = {
  requests24h: number | null;
  latencyMs: number | null;
  errorRate: number | null;
  detail: string;
};

function meterValue(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parseWorkerMeters(payload: unknown): WorkerMetersView {
  const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const meters = body.meters && typeof body.meters === 'object' ? (body.meters as Record<string, unknown>) : body;
  return {
    requests24h: meterValue(meters.requests24h as number | null),
    latencyMs: meterValue(meters.latencyMs as number | null),
    errorRate: meterValue(meters.errorRate as number | null),
    detail:
      typeof meters.detail === 'string' && meters.detail
        ? meters.detail
        : 'Counts come from stored /w/ invocation logs on this control plane.',
  };
}

export function parseWorkerMeterRows(payload: unknown): WorkerMeterRow[] {
  const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const workers = Array.isArray(body.workers) ? body.workers : [];
  return workers.map((row, index) => {
    const item = row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
    return {
      id: String(item.id || index),
      name: String(item.name || item.id || 'worker'),
      requests24h: meterValue(item.requests24h as number | null),
      latencyMs: meterValue(item.latencyMs as number | null),
      errorRate: meterValue(item.errorRate as number | null),
    };
  });
}

export function WorkerMetersPanel({
  meters,
  workers,
  loading,
  error,
  emptyHint,
}: {
  meters: WorkerMetersView | null;
  workers: WorkerMeterRow[];
  loading: boolean;
  error: string | null;
  emptyHint: string;
}) {
  if (loading && !meters) {
    return (
      <div className="space-y-2 rounded border border-hairline p-4" role="status">
        <p className="text-sm font-medium">Loading worker invocation counts</p>
        <p className="text-xs text-text-muted-v4">Counts come from stored cloud_worker_logs. Empty stays empty.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Requests 24h" value={meters?.requests24h ?? null} />
        <HonestMeter label="Latency ms" value={meters?.latencyMs ?? null} />
        <HonestMeter label="Error rate" value={meters?.errorRate ?? null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        {meters?.detail || 'Counts come from stored /w/ invocation logs. They are not a worldwide isolate meter.'}
      </p>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {workers.length === 0 ? (
        <ConsoleEmpty title="No worker meters" hint={emptyHint} />
      ) : (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Worker</th>
                <th>Requests 24h</th>
                <th>Latency ms</th>
                <th>Error rate</th>
              </tr>
            </thead>
            <tbody>
              {workers.map((row) => (
                <tr key={row.id}>
                  <td className="font-mono text-xs">{row.name}</td>
                  <td>{row.requests24h == null ? 'Unavailable' : row.requests24h}</td>
                  <td>{row.latencyMs == null ? 'Unavailable' : row.latencyMs}</td>
                  <td>{row.errorRate == null ? 'Unavailable' : row.errorRate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
