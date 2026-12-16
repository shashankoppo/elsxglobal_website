'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Entry = {
  provider: string;
  name: string;
  role: string;
  license: string;
  upstream: string;
  status: string;
  integratesWith: string[];
};

export default function OpensourceStackPage() {
  const [catalog, setCatalog] = useState<Entry[]>([]);
  const [connectors, setConnectors] = useState<
    Array<{ id: string; name: string; status: string; summary: string }>
  >([]);

  useEffect(() => {
    fetch('/api/opensource/catalog')
      .then((r) => r.json())
      .then((j) => {
        setCatalog(j.data?.catalog || []);
        setConnectors(j.data?.connectors || []);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Open-source stack</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Self-hosted OSS weaponized for VaultHost: ConeShare VDR, Nextcloud, MinIO, OnlyOffice,
          Matrix, n8n. Wired into deal rooms and connectors — not marketing fluff.
        </p>
        <p className="text-xs mt-2">
          <Link href="/portal/deal-room" className="text-signal underline">
            Deal rooms
          </Link>
          {' · '}
          Deploy overlay: <code className="text-[10px]">docker-compose.oss.yml</code>
        </p>
      </div>

      <ul className="space-y-3">
        {catalog.map((e) => (
          <li key={e.provider} className="rounded-xl border border-border p-4">
            <div className="flex justify-between gap-2">
              <h2 className="font-medium">{e.name}</h2>
              <span className="text-[10px] uppercase text-muted-foreground">{e.status}</span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">{e.role}</p>
            <p className="text-xs mt-2">
              {e.license} ·{' '}
              <a href={e.upstream} className="text-signal underline" target="_blank" rel="noreferrer">
                upstream
              </a>
            </p>
            <p className="text-[10px] text-muted-foreground mt-1">
              Integrates: {e.integratesWith.join(', ')}
            </p>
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
