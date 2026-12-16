'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/portal/PortalShell';

type Svc = {
  id: string;
  name: string;
  onion_hostname?: string | null;
  status: string;
};

export default function OnionHostingPage() {
  const [services, setServices] = useState<Svc[]>([]);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/cloud/onion');
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Failed');
      return;
    }
    setServices(json.data?.services || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/cloud/onion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Failed');
      if (json.checkout) setMsg(`${json.error} — ${json.checkout}`);
      return;
    }
    setName('');
    await load();
  }

  return (
    <PortalShell
      breadcrumbs={[
        { href: '/portal/cloud', label: 'Cloud' },
        { label: 'Onion hosting' },
      ]}
    >
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Onion hosting</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Map a service to a Tor <code className="text-xs">.onion</code> address. Requires a Tor
            daemon on your infrastructure node — this is not a claim that we operate the Tor network.
            Purchase{' '}
            <Link href="/vaulthost/pricing?category=privacy" className="text-signal underline">
              Onion Hosting Starter
            </Link>
            .
          </p>
        </div>

        <form onSubmit={create} className="flex gap-2">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Service label"
            className="flex-1 rounded border px-3 py-2 text-sm bg-background"
          />
          <button type="submit" className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold">
            Request
          </button>
        </form>
        {msg && <p className="text-sm text-red-500">{msg}</p>}

        <ul className="space-y-2">
          {services.map((s) => (
            <li key={s.id} className="rounded border border-border px-3 py-2 text-sm">
              <span className="font-medium">{s.name}</span>
              <span className="text-muted-foreground"> · {s.status}</span>
              {s.onion_hostname && (
                <span className="block font-mono text-xs mt-1">{s.onion_hostname}</span>
              )}
            </li>
          ))}
          {!services.length && (
            <li className="text-sm text-muted-foreground">No onion services yet.</li>
          )}
        </ul>
      </div>
    </PortalShell>
  );
}
