'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

function catalogRows(payload: unknown): DeskRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  const resources = Array.isArray(data.resources) ? data.resources : [];
  return extractDeskRows({ data: { resources } });
}

export type CatalogDeskEvent = {
  id?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

export function catalogMeta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

export function useCatalogDesk(opts: { kind: string; path: string; loadError: string; saveError: string }) {
  const { kind, path, loadError, saveError } = opts;
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<CatalogDeskEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasData, setHasData] = useState(false);
  const hasLoaded = useRef(false);

  const load = useCallback(async () => {
    if (hasLoaded.current) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, loadError));
        return;
      }
      const next = catalogRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
      setError(null);
      hasLoaded.current = true;
      setHasData(true);
    } catch {
      setError(loadError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [kind, loadError]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const loadEvents = useCallback(
    async (id: string) => {
      try {
        const res = await fetch('/api/portal/catalog', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, id, action: 'logs' }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setEvents([]);
          setError(apiErrorMessage(json, 'Desk events could not be loaded. Retry on this leaf.'));
          return;
        }
        const payload = json?.data && typeof json.data === 'object' ? json.data : json;
        setEvents(Array.isArray(payload?.events) ? (payload.events as CatalogDeskEvent[]) : []);
      } catch {
        setEvents([]);
        setError('Desk events could not be loaded. Check the connection and retry.');
      }
    },
    [kind],
  );

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/catalog', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ...body }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, saveError));
        return { ok: false as const, resource: null as DeskRow | null };
      }
      const payload = json?.data && typeof json.data === 'object' ? json.data : json;
      await load();
      return { ok: true as const, resource: (payload?.resource || null) as DeskRow | null };
    } catch {
      setError(saveError);
      return { ok: false as const, resource: null as DeskRow | null };
    } finally {
      setBusy(false);
    }
  }

  async function create(name: string, metadata: Record<string, string>) {
    const result = await post({ name, metadata });
    if (result.ok && result.resource?.id) setSelectedId(result.resource.id);
    return result.ok;
  }

  async function saveFields(id: string, fields: Record<string, string>) {
    for (const [key, value] of Object.entries(fields)) {
      const result = await post({ id, action: 'settings', payload: { key, value } });
      if (!result.ok) return false;
    }
    return true;
  }

  async function run(id: string, action: string, payload?: Record<string, string>) {
    const result = await post({ id, action, payload });
    return result.ok ? result.resource : null;
  }

  async function toggle(row: DeskRow) {
    const action = row.status === 'disabled' ? 'enable' : 'disable';
    const result = await post({ id: row.id, action });
    return result.ok ? action : null;
  }

  async function remove(id: string, deleteError: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, deleteError));
        return false;
      }
      setSelectedId(null);
      await load();
      return true;
    } catch {
      setError(deleteError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    rows,
    events,
    setEvents,
    loading,
    refreshing,
    busy,
    error,
    setError,
    notice,
    setNotice,
    selectedId,
    setSelectedId,
    live,
    hasData,
    load,
    loadEvents,
    create,
    saveFields,
    run,
    toggle,
    remove,
    post,
  };
}
