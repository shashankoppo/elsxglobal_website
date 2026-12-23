'use client';

import { useEffect, useState } from 'react';

type AppRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  maturity: string;
  enabled: boolean;
};

export default function AdminAppsPage() {
  const [apps, setApps] = useState<AppRow[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/platform/apps');
    const json = await res.json();
    setApps(json.data?.apps || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function toggle(id: string, enabled: boolean) {
    setMsg('');
    const res = await fetch('/api/platform/apps', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, enabled }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Update failed');
      return;
    }
    await load();
  }

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Platform apps</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Odoo-style module toggles. Disabled apps hide portal nav and gate customer APIs — admin sidebar stays fully visible for ops.
        </p>
        <div className="flex flex-wrap gap-3 text-sm mt-2">
          <button
            type="button"
            className="rounded bg-signal px-3 py-1.5 font-semibold text-black"
            onClick={async () => {
              setMsg('');
              await load();
              setMsg('Registry synced');
            }}
          >
            Sync registry
          </button>
          <a href="/admin/sync/" className="text-signal underline self-center">
            Catalog sync
          </a>
          <a href="/vaulthost/downloads/" className="text-signal underline self-center">
            Download packs
          </a>
        </div>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      <ul className="space-y-2">
        {apps.map((a) => (
          <li
            key={a.id}
            className="rounded-xl border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium text-sm">
                {a.name}{' '}
                <span className="text-[10px] uppercase text-muted-foreground">
                  {a.maturity} · {a.category}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">{a.description}</p>
              <p className="font-mono text-[10px] mt-1">{a.id}</p>
              <a href={`/api/downloads/app-${a.id}`} className="text-xs text-signal underline">
                Download pack
              </a>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={a.enabled}
                onChange={(e) => void toggle(a.id, e.target.checked)}
              />
              Enabled
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
