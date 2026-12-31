'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { catalogMeta, type CatalogDeskEvent } from '@/hooks/use-catalog-desk';

const DESK_API = '/api/portal/network-desk';

function catalogRows(payload: unknown): DeskRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  const resources = Array.isArray(data.resources) ? data.resources : [];
  return extractDeskRows({ data: { resources } });
}

export function useNetworkDesk(opts: { kind: string; path: string; loadError: string; saveError: string }) {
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

  const applyRows = useCallback((next: DeskRow[], nextEvents: CatalogDeskEvent[] = []) => {
    setRows(next);
    setEvents(nextEvents);
    setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
    setError(null);
    hasLoaded.current = true;
    setHasData(true);
  }, []);

  const load = useCallback(async () => {
    if (hasLoaded.current) setRefreshing(true);
    else setLoading(true);
    try {
      const catalog = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      const catalogJson = await catalog.json().catch(() => null);
      if (catalog.ok) {
        const desk = await fetch(`${DESK_API}?kind=${encodeURIComponent(kind)}`, { cache: 'no-store', credentials: 'include' });
        const deskJson = await desk.json().catch(() => null);
        const payload = deskJson?.data && typeof deskJson.data === 'object' ? deskJson.data : deskJson;
        const deskRows = desk.ok ? catalogRows(deskJson) : [];
        applyRows(deskRows.length ? deskRows : catalogRows(catalogJson), Array.isArray(payload?.events) ? payload.events : []);
        return;
      }
      const fallback = await fetch(`${DESK_API}?kind=${encodeURIComponent(kind)}`, { cache: 'no-store', credentials: 'include' });
      const fallbackJson = await fallback.json().catch(() => null);
      if (!fallback.ok) {
        setError(apiErrorMessage(fallbackJson, apiErrorMessage(catalogJson, loadError)));
        return;
      }
      const payload = fallbackJson?.data && typeof fallbackJson.data === 'object' ? fallbackJson.data : fallbackJson;
      applyRows(catalogRows(fallbackJson), Array.isArray(payload?.events) ? payload.events : []);
    } catch {
      setError(loadError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [applyRows, kind, loadError]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  async function catalogPost(body: Record<string, unknown>) {
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, ...body }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  }

  async function deskPost(body: Record<string, unknown>) {
    const res = await fetch(DESK_API, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, ...body }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, json };
  }

  async function create(name: string, metadata: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      const created = await catalogPost({ name, metadata });
      if (!created.ok) {
        const fallback = created.status >= 500 ? await deskPost({ action: 'create', name, metadata }) : null;
        if (!fallback?.ok) {
          setError(apiErrorMessage(fallback?.json || created.json, saveError));
          return false;
        }
      }
      await load();
      return true;
    } catch {
      setError(saveError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveFields(id: string, fields: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      for (const [key, value] of Object.entries(fields)) {
        const saved = await catalogPost({ id, action: 'settings', payload: { key, value } });
        if (!saved.ok) {
          const fallback = await deskPost({ action: 'save', id, metadata: fields });
          if (!fallback.ok) {
            setError(apiErrorMessage(fallback.json, apiErrorMessage(saved.json, saveError)));
            return false;
          }
          await load();
          return true;
        }
      }
      await load();
      return true;
    } catch {
      setError(saveError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: DeskRow) {
    const action = row.status === 'disabled' ? 'enable' : 'disable';
    setBusy(true);
    setError(null);
    try {
      const ran = await catalogPost({ id: row.id, action });
      if (!ran.ok) {
        const fallback = await deskPost({ action, id: row.id });
        if (!fallback.ok) {
          setError(apiErrorMessage(fallback.json, apiErrorMessage(ran.json, saveError)));
          return null;
        }
      }
      await load();
      return action;
    } catch {
      setError(saveError);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function probe(id: string) {
    setBusy(true);
    setError(null);
    try {
      const probed = await deskPost({ action: 'probe', id });
      if (!probed.ok) {
        setError(apiErrorMessage(probed.json, 'The probe did not complete.'));
        return false;
      }
      await load();
      return true;
    } catch {
      setError('The probe did not complete. Check the connection and retry.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function pick(id: string) {
    setBusy(true);
    setError(null);
    try {
      const picked = await deskPost({ action: 'pick', id });
      if (!picked.ok) {
        setError(apiErrorMessage(picked.json, 'The in-process picker did not name an origin.'));
        return null;
      }
      const payload = picked.json?.data && typeof picked.json.data === 'object' ? picked.json.data : picked.json;
      await load();
      return String(payload?.pick?.origin || '');
    } catch {
      setError('The in-process picker did not name an origin.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, deleteError: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) {
        const fallback = await fetch(`${DESK_API}?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'include',
        });
        const json = await fallback.json().catch(() => null);
        if (!fallback.ok) {
          setError(apiErrorMessage(json, deleteError));
          return false;
        }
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
    create,
    saveFields,
    toggle,
    probe,
    pick,
    remove,
    meta: catalogMeta,
  };
}
