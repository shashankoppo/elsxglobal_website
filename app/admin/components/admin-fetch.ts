'use client';

import { createClient } from '@/lib/supabase';

export { createClient };

type Snapshot = { status: number; body: string; headers: [string, string][] };

const inflight = new Map<string, Promise<Snapshot>>();
const RETRY_STATUS = new Set([429, 502, 503, 504]);
const READ_ACTIONS = new Set([
  'stats',
  'staff-session',
  'ops-queue',
  'system-diagnostics',
  'global-search',
  'order-detail',
  'list-admin-notifications',
]);

/** Only read-only actions are deduplicated or retried. */
export function isAdminReadAction(action: string): boolean {
  if (READ_ACTIONS.has(action)) return true;
  if (/sync|refresh|repair|heal|create|generate|send|run|collect|export/.test(action)) return false;
  return /^(get|list|search)-/.test(action);
}

function post(body: string): Promise<Response> {
  return fetch(`/api/admin/`, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
    },
    body,
  });
}

async function readWithRetry(body: string): Promise<Snapshot> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await post(body);
      if (attempt < 2 && RETRY_STATUS.has(res.status)) {
        await res.body?.cancel().catch(() => undefined);
      } else {
        return {
          status: res.status,
          body: await res.text(),
          headers: [['Content-Type', res.headers.get('Content-Type') || 'application/json']],
        };
      }
    } catch (err) {
      if (attempt >= 2) throw err;
    }
    await new Promise((r) => setTimeout(r, 250 * 2 ** attempt + Math.random() * 150));
  }
}

export async function adminFetch(action: string, payload?: any) {
  const body = JSON.stringify({ action, ...payload });
  if (!isAdminReadAction(action)) return post(body);

  let pending = inflight.get(body);
  if (!pending) {
    pending = readWithRetry(body).finally(() => inflight.delete(body));
    inflight.set(body, pending);
  }
  const snap = await pending;
  const empty = snap.status === 204 || snap.status === 205 || snap.status === 304;
  return new Response(empty ? null : snap.body, { status: snap.status, headers: snap.headers });
}
