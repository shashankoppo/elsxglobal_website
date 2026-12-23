'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type Artifact = {
  id: string;
  name: string;
  kind: string;
  description: string;
  href: string;
  maturity: string;
};

export function DownloadsCatalog({
  title = 'Downloads',
  intro,
}: {
  title?: string;
  intro?: string;
}) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [kind, setKind] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/downloads')
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Unable to list downloads');
        setArtifacts(json.data?.artifacts || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to list downloads'));
  }, []);

  const filtered = useMemo(
    () => (kind ? artifacts.filter((a) => a.kind === kind) : artifacts),
    [artifacts, kind]
  );

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {intro ||
            'Download the TypeScript SDK, OpenAPI contract, app packs, and module kits. Enable entitlements separately in Portal → Modules.'}
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          TypeScript SDK is downloadable here and is not published on npm. Go, Python, and Terraform providers are not
          shipped.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          { id: '', label: 'All' },
          { id: 'sdk', label: 'SDK' },
          { id: 'openapi', label: 'OpenAPI' },
          { id: 'app', label: 'Apps' },
          { id: 'module', label: 'Modules' },
        ].map((k) => (
          <button
            key={k.id || 'all'}
            type="button"
            onClick={() => setKind(k.id)}
            className={`rounded-full border px-3 py-1 text-xs ${
              kind === k.id ? 'bg-signal/15 border-signal/40' : 'border-border text-muted-foreground'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <ul className="space-y-3">
        {filtered.map((a) => (
          <li key={a.id} className="rounded-xl border border-border p-4 flex flex-wrap justify-between gap-3">
            <div>
              <p className="font-medium text-sm">
                {a.name}{' '}
                <span className="text-[10px] uppercase text-muted-foreground">
                  {a.kind} · {a.maturity}
                </span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">{a.description}</p>
            </div>
            <a href={a.href} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black h-fit">
              Download
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        After download, open{' '}
        <Link href="/portal/marketplace/" className="text-signal underline">
          Modules
        </Link>{' '}
        to enable the account entitlement.
      </p>
    </div>
  );
}
