'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDeskSync } from '@/hooks/use-desk-sync';

type Entry = {
  provider: string;
  name: string;
  role: string;
  license: string;
  upstream: string;
  status: string;
  integratesWith: string[];
};

function displayName(provider: string, fallback: string): string {
  const names: Record<string, string> = {
    coneshare: 'VaultVDR',
    nextcloud: 'VaultFiles',
    minio: 'VaultObject',
    onlyoffice: 'VaultDocs',
    matrix: 'VaultChat bridge',
    n8n: 'VaultAutomation',
    outline: 'VaultWiki',
  };
  return names[provider] || fallback;
}

function displayRole(provider: string, fallback: string): string {
  const roles: Record<string, string> = {
    coneshare: 'Virtual data room for deal rooms.',
    nextcloud: 'Team files for the account.',
    minio: 'Object storage for collaboration.',
    onlyoffice: 'Document editing.',
    matrix: 'Team messaging bridge.',
    n8n: 'Workflow automation.',
    outline: 'Internal knowledge.',
  };
  return roles[provider] || fallback;
}

export default function OpensourceStackPage() {
  const [catalog, setCatalog] = useState<Entry[]>([]);
  const [connectors, setConnectors] = useState<
    Array<{ id: string; name: string; status: string; summary: string }>
  >([]);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/opensource/catalog', { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setLoadError(j.error?.message || j.error || 'Open-source catalog could not be loaded');
        setCatalog([]);
        setConnectors([]);
        return;
      }
      setLoadError('');
      setCatalog(j.data?.catalog || []);
      setConnectors(j.data?.connectors || []);
    } catch {
      setLoadError('Open-source catalog could not be loaded');
      setCatalog([]);
      setConnectors([]);
    }
  }, []);

  useDeskSync({ path: '/portal/opensource', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Open-source stack</h1>
        <p className="text-sm text-muted-foreground mt-1">
          VaultHost collaboration tools for deal rooms, files, and connected services. Adapter reachability is probed live. Unreachable stays unreachable. Empty stays empty.
        </p>
        {loadError ? <p className="mt-2 text-sm text-red-500">{loadError}</p> : null}
        <p className="text-xs mt-2">
          <Link href="/portal/deal-room" className="text-signal underline">
            Deal rooms
          </Link>
        </p>
      </div>

      {catalog.length === 0 && !loadError ? (
        <p className="text-sm text-muted-foreground">No adapter rows are published for this account yet.</p>
      ) : null}

      <ul className="space-y-3">
        {catalog.map((e) => (
          <li key={e.provider} className="rounded-xl border border-border p-4">
            <div className="flex justify-between gap-2">
              <h2 className="font-medium">{displayName(e.provider, e.name)}</h2>
              <span className="text-[10px] uppercase text-muted-foreground">{e.status}</span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">{displayRole(e.provider, e.role)}</p>
          </li>
        ))}
      </ul>

      <div>
        <h2 className="font-medium mb-2">Connector health slots</h2>
        <ul className="text-xs font-mono space-y-1">
          {connectors.map((c) => (
            <li key={c.id}>
              {c.id} · {c.status} — {c.summary}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
