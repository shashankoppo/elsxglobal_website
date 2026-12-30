'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '../components/admin-fetch';

type Snapshot = {
  generatedAt: string;
  sources: Record<string, { registry?: number; active?: number; firstParty?: number; artifacts?: number; note: string }>;
};

export default function AdminSyncPage() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/platform/sync');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Unable to load sync snapshot');
      return;
    }
    setSnap(json.data);
  }

  useEffect(() => {
    void load();
  }, []);

  async function syncApps() {
    setMsg('');
    const res = await fetch('/api/platform/apps');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'App sync failed');
      return;
    }
    setMsg(`Apps synced · ${(json.data?.apps || []).length} modules`);
    await load();
  }

  async function syncPlans() {
    setMsg('');
    const res = await adminFetch('sync-catalog-plans', {});
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Plan sync failed');
      return;
    }
    setMsg(`Plans synced · ${json.syncedCount ?? json.synced ?? 'registry'} SKUs`);
    await load();
  }

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Catalog sync</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Registry sources for apps and plans. App sync upserts platform_apps without flipping existing enabled toggles.
          Plan sync writes the plan registry into hosting_plans.
        </p>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void syncApps()} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Sync platform apps
        </button>
        <button type="button" onClick={() => void syncPlans()} className="rounded border border-border px-3 py-2 text-sm font-semibold">
          Sync catalog plans
        </button>
      </div>
      {snap && (
        <ul className="space-y-2 text-sm">
          {Object.entries(snap.sources).map(([key, value]) => (
            <li key={key} className="rounded border border-border p-3">
              <p className="font-medium capitalize">{key}</p>
              <p className="text-xs text-muted-foreground mt-1">{value.note}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Last snapshot {snap?.generatedAt || '—'}. Downloads live at{' '}
        <Link href="/portal/downloads/" className="text-signal underline">
          /portal/downloads
        </Link>
        .
      </p>
    </div>
  );
}
