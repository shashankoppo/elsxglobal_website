'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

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

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Catalog sync</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Registry sources for apps, plans, modules, reseller catalog, and download packs. App sync upserts platform_apps
          without flipping existing enabled toggles.
        </p>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      <button type="button" onClick={() => void syncApps()} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
        Sync platform apps
      </button>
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
        <Link href="/vaulthost/downloads/" className="text-signal underline">
          /vaulthost/downloads
        </Link>
        .
      </p>
    </div>
  );
}
