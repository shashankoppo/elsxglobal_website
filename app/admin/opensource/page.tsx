'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

export default function AdminOpensourcePage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({
    provider: 'coneshare',
    name: 'primary',
    base_url: '',
    api_key: '',
    username: '',
    password: '',
  });

  async function load() {
    const [listRes, catRes] = await Promise.all([
      adminFetch('oss-list-integrations', {}),
      fetch('/api/opensource/catalog').then((r) => r.json()),
    ]);
    const listJson = await listRes.json().catch(() => ({}));
    if (!listRes.ok) {
      setRows([]);
      setCatalog([]);
      setMsg((listJson as { error?: string }).error || 'Open-source integrations could not be loaded');
      return;
    }
    setRows((listJson as { integrations?: Array<Record<string, unknown>> }).integrations || []);
    setCatalog(catRes.data?.catalog || []);
    setMsg('');
  }

  useEffect(() => {
    void load();
  }, []);

  async function save() {
    const res = await adminFetch('oss-upsert-integration', {
      provider: form.provider,
      name: form.name,
      base_url: form.base_url,
      api_key: form.api_key || null,
      username: form.username || null,
      password: form.password || null,
      auth_mode: form.api_key ? 'api_key' : 'basic',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Save failed');
      return;
    }
    setMsg('Saved');
    setForm({ ...form, api_key: '', password: '' });
    await load();
  }

  async function health(id: string) {
    const res = await adminFetch('oss-health', { id });
    const json = await res.json().catch(() => ({}));
    setMsg(JSON.stringify(json.health || json));
    await load();
  }

  const deskOss = useAutoDesk(rows, 'oss', { source: rows });
  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Open-source integrations</h1>
        <p className="text-sm text-muted-foreground mt-1">
          VaultVDR adapters, Nextcloud, MinIO, and collaboration slots. Secrets never echo back.
        </p>
      </div>

      {msg && <p className="text-sm text-muted-foreground break-all">{msg}</p>}

      <div className="rounded-xl border border-border p-4 space-y-2">
        <h2 className="font-medium text-sm">Add / update</h2>
        <select
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          value={form.provider}
          onChange={(e) => setForm({ ...form, provider: e.target.value })}
        >
          {['coneshare', 'nextcloud', 'minio', 'onlyoffice', 'matrix', 'n8n', 'outline'].map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <input
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="name (e.g. primary)"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="https://vdr.example.com"
          value={form.base_url}
          onChange={(e) => setForm({ ...form, base_url: e.target.value })}
        />
        <input
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="API key (optional)"
          value={form.api_key}
          onChange={(e) => setForm({ ...form, api_key: e.target.value })}
        />
        <input
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="username (ConeShare/Nextcloud)"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
        />
        <input
          type="password"
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="password (optional)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <button
          type="button"
          onClick={() => void save()}
          className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold"
        >
          Save integration
        </button>
      </div>

      <div>
        <h2 className="font-medium mb-2">Configured ({rows.length})</h2>
        <AutoToolbar desk={deskOss} />
        <ul className="space-y-2 text-sm">
          {deskOss.visible.map((r) => (
            <li key={String(r.id)} className="rounded border border-border px-3 py-2 flex justify-between gap-2">
              <span className="font-mono text-xs">
                {String(r.provider)} · {String(r.name)} · {String(r.status)} ·{' '}
                {r.last_health_ok === true ? 'healthy' : r.last_health_ok === false ? 'down' : '—'}
              </span>
              <button
                type="button"
                className="text-xs underline"
                onClick={() => void health(String(r.id))}
              >
                Health
              </button>
            </li>
          ))}
        </ul>
        <DeskPager desk={deskOss} />
      </div>

      <div>
        <h2 className="font-medium mb-2">Catalog</h2>
        <ul className="text-xs space-y-1">
          {catalog.map((c) => (
            <li key={String(c.provider)}>
              {String(c.name)} · {String(c.status)} · {String(c.license)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
