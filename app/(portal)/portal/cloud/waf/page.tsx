'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Policy = {
  id: string;
  name: string;
  mode: string;
  ruleset: string;
  status: string;
  provider: string;
};

export default function PortalWafPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'detect' | 'block'>('detect');

  async function load() {
    const res = await fetch('/api/cloud/waf');
    const json = await res.json();
    setPolicies(json.data?.policies || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/cloud/waf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mode, ruleset: 'owasp_core' }),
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
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">VaultWAF</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Policy plane (beta). Not a global scrubbing network until edge-waf is real.
          Purchase{' '}
          <Link href="/vaulthost/pricing?category=waf" className="text-signal underline">
            WAF Starter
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
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as 'detect' | 'block')}
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        >
          <option value="detect">Detect (log)</option>
          <option value="block">Block</option>
        </select>
        <button type="submit" className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold">
          Create policy
        </button>
      </form>

      {msg && <p className="text-sm text-red-500">{msg}</p>}

      <ul className="space-y-2">
        {policies.map((p) => (
          <li key={p.id} className="rounded border border-border px-3 py-2 text-sm">
            <span className="font-medium">{p.name}</span>
            <span className="text-muted-foreground">
              {' '}
              · {p.mode} · {p.ruleset} · {p.status}
            </span>
          </li>
        ))}
        {!policies.length && (
          <li className="text-sm text-muted-foreground">No WAF policies yet.</li>
        )}
      </ul>
    </div>
  );
}
