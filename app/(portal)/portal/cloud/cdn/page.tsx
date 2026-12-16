'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Policy = {
  id: string;
  name: string;
  domain?: string | null;
  origin_url?: string | null;
  status: string;
  provider: string;
  cache_ttl_seconds?: number;
};

export default function PortalCdnPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [origin, setOrigin] = useState('');

  async function load() {
    const res = await fetch('/api/cloud/cdn');
    const json = await res.json();
    setPolicies(json.data?.policies || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/cloud/cdn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, domain, origin_url: origin }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Failed');
      if (json.checkout) setMsg(`${json.error} — ${json.checkout}`);
      return;
    }
    setName('');
    setDomain('');
    setOrigin('');
    await load();
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">VaultCDN</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Control-plane policies (beta). Edge push stays manual until the edge-cdn connector is real.
          Purchase{' '}
          <Link href="/vaulthost/pricing?category=cdn" className="text-signal underline">
            CDN Starter
          </Link>
          .
        </p>
      </div>

      <form onSubmit={create} className="space-y-2 rounded-xl border border-border p-4">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Policy name"
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="Domain (optional)"
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <input
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder="Origin URL (optional)"
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <button type="submit" className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold">
          Create policy
        </button>
      </form>

      {msg && <p className="text-sm text-red-500">{msg}</p>}

      <ul className="space-y-2">
        {policies.map((p) => (
          <li key={p.id} className="rounded border border-border px-3 py-2 text-sm">
            <span className="font-medium">{p.name}</span>
            <span className="text-muted-foreground"> · {p.status} · {p.provider}</span>
            {p.domain && <span className="block text-xs text-muted-foreground">{p.domain}</span>}
          </li>
        ))}
        {!policies.length && (
          <li className="text-sm text-muted-foreground">No CDN policies yet.</li>
        )}
      </ul>
    </div>
  );
}
