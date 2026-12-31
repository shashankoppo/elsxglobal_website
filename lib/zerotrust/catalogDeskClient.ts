import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';

export type ZtCatalogEvent = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

export type ZtCatalogFinding = { source?: string; name?: string; matcher?: string; snippet?: string };

export function ztDeskApiPath(kind: string): string {
  return kind === 'dex' ? '/api/portal/network-desk' : '/api/portal/zt-network-desk';
}

export function metaText(row: DeskRow | null, key: string): string {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

export function rowsFromZtPayload(payload: unknown): DeskRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  if (Array.isArray(data.resources)) return extractDeskRows({ data: { resources: data.resources } });
  return extractDeskRows(payload);
}

export function eventsFromZtPayload(payload: unknown): ZtCatalogEvent[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  return Array.isArray(data.events) ? (data.events as ZtCatalogEvent[]) : [];
}

export function adapterFromZtPayload(payload: unknown): 'catalog' | 'in-process' {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  return data.adapter === 'in-process' ? 'in-process' : 'catalog';
}

export function parseZtFindings(row: DeskRow | null): ZtCatalogFinding[] {
  if (!row) return [];
  const raw = row.metadata?.lastFindings;
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object') as ZtCatalogFinding[];
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed.filter((item) => item && typeof item === 'object') as ZtCatalogFinding[]) : [];
  } catch {
    return [];
  }
}

export async function loadZtCatalogDesk(kind: string): Promise<{
  ok: boolean;
  rows: DeskRow[];
  events: ZtCatalogEvent[];
  adapter: 'catalog' | 'in-process';
  error: string | null;
}> {
  try {
    const desk = await fetch(`${ztDeskApiPath(kind)}?kind=${encodeURIComponent(kind)}`, { cache: 'no-store', credentials: 'include' });
    const deskJson = await desk.json().catch(() => null);
    if (desk.ok) {
      return {
        ok: true,
        rows: rowsFromZtPayload(deskJson),
        events: eventsFromZtPayload(deskJson),
        adapter: adapterFromZtPayload(deskJson),
        error: null,
      };
    }
    const catalog = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`, { cache: 'no-store', credentials: 'include' });
    const catalogJson = await catalog.json().catch(() => null);
    if (!catalog.ok) {
      return {
        ok: false,
        rows: [],
        events: [],
        adapter: 'catalog',
        error: apiErrorMessage(deskJson, apiErrorMessage(catalogJson, 'This desk could not be loaded. Retry on this leaf.')),
      };
    }
    return {
      ok: true,
      rows: rowsFromZtPayload(catalogJson),
      events: [],
      adapter: 'catalog',
      error: null,
    };
  } catch {
    return { ok: false, rows: [], events: [], adapter: 'catalog', error: 'This desk could not be loaded. Check the connection and retry.' };
  }
}

export async function postZtCatalogDesk(kind: string, body: Record<string, unknown>) {
  const res = await fetch(ztDeskApiPath(kind), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, ...body }),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

export async function postZtCatalogFallback(kind: string, body: Record<string, unknown>) {
  const res = await fetch('/api/portal/catalog', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, ...body }),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, json };
}

export async function deleteZtCatalogDesk(kind: string, id: string) {
  const desk = await fetch(`${ztDeskApiPath(kind)}?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (desk.ok) return { ok: true as const, json: await desk.json().catch(() => null) };
  const catalog = await fetch(`/api/portal/catalog?id=${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
  const json = await catalog.json().catch(() => null);
  return { ok: catalog.ok, json };
}
