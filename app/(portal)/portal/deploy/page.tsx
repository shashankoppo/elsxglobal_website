'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type AppItem = { id: string; name: string; summary: string; kind?: 'guest' | 'helper' };
type ServiceItem = { id: string; plan_name?: string; status?: string; ip_address?: string | null; hostname?: string | null };

export default function OneClickDeployPage() {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [serviceId, setServiceId] = useState('');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState('');
  const [command, setCommand] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/portal/one-click')
      .then((res) => res.json())
      .then((json) => {
        setApps(json.apps || []);
        setServices(json.services || []);
        if (json.services?.[0]?.id) setServiceId(json.services[0].id);
      })
      .catch(() => setError('Could not load servers'));
  }, []);

  const visibleApps = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? apps.filter((app) => `${app.name} ${app.id} ${app.summary}`.toLowerCase().includes(needle))
      : apps;
    return filtered.slice(0, 80);
  }, [apps, query]);

  async function install(appId: string) {
    setError('');
    setResult('');
    setCommand('');
    const res = await fetch('/api/portal/one-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId, appId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Install was not queued');
      return;
    }
    setResult(json.message || 'Saved');
    setCommand(json.command || '');
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">One-click apps</h1>
        <p className="text-sm text-muted-foreground mt-2">
          {apps.length} stacks are in the catalog, including every helper-script container app. Selecting a helper app
          creates and sets up that container on the Proxmox host when host SSH is configured. Guest stacks still install
          on a server you already bought. For account module entitlements, use{' '}
          <Link className="text-signal underline" href="/portal/marketplace">
            Modules
          </Link>
          .
        </p>
      </div>
      {services.length === 0 ? (
        <p className="text-sm">No server on this account. <Link className="text-signal" href="/vaulthost/pricing">Buy a plan</Link> first.</p>
      ) : (
        <label className="block text-sm">
          Server
          <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2">
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.plan_name || 'Server'} · {service.ip_address || service.status || 'no address'}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm">
        Search apps
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="WordPress, Docker, Nextcloud..."
          className="mt-1 w-full rounded border border-border bg-background px-3 py-2"
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Showing {visibleApps.length} of {apps.length} apps{query ? ` matching “${query}”` : ''}.
      </p>
      <div className="grid gap-3">
        {visibleApps.map((app) => (
          <article key={`${app.kind || 'guest'}-${app.id}`} className="rounded border border-border p-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">{app.name}</h2>
              <p className="text-sm text-muted-foreground">{app.summary}</p>
            </div>
            <button type="button" disabled={!serviceId} onClick={() => install(app.id)} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">
              {app.kind === 'helper' ? 'Create container' : 'Install'}
            </button>
          </article>
        ))}
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {result && <p className="text-sm">{result}</p>}
      {command && <pre className="overflow-x-auto rounded border border-border p-3 text-xs">{command}</pre>}
    </div>
  );
}
