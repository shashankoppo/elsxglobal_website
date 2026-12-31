'use client';

import { useCallback, useEffect, useState } from 'react';
import { StatusBoard, type HealthSnapshotView } from '@/components/health/StatusBoard';
import type { StatusPayload } from '@/lib/health/status-view';

export type { StatusPayload };

async function readJson(path: string): Promise<{ ok: boolean; status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(path, { cache: 'no-store' });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { ok: res.ok, status: res.status, json };
}

export default function StatusClient({ initial }: { initial: StatusPayload }) {
  const [data, setData] = useState<StatusPayload>(initial);
  const [health, setHealth] = useState<HealthSnapshotView>({
    live: null,
    ready: null,
    liveError: null,
    readyError: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadHealth = useCallback(async () => {
    const [live, ready] = await Promise.all([readJson('/api/health/live/'), readJson('/api/health/')]);
    setHealth({
      live: live.ok && live.json?.status ? String(live.json.status) : null,
      ready: ready.json?.status ? String(ready.json.status) : null,
      liveError: live.ok ? null : `Liveness probe failed (${live.status})`,
      readyError: ready.ok || ready.status === 503 ? null : `Health probe failed (${ready.status})`,
    });
  }, []);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (opts?.silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [status] = await Promise.all([readJson('/api/status/'), loadHealth()]);
      if (!status.ok) throw new Error(`Status probe failed (${status.status})`);
      const json = status.json as StatusPayload | null;
      if (!json || !Array.isArray(json.components)) throw new Error('Status probe returned no component rows');
      setData(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to load live status');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadHealth]);

  useEffect(() => {
    void loadHealth();
    const id = setInterval(() => void load({ silent: true }), 60_000);
    return () => clearInterval(id);
  }, [load, loadHealth]);

  return (
    <StatusBoard
      data={data}
      health={health}
      error={error}
      loading={loading && !data}
      refreshing={refreshing || loading}
      onRefresh={() => void load()}
      variant="public"
    />
  );
}
