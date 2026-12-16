'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Listing = {
  slug: string;
  name: string;
  tagline?: string | null;
  category: string;
  maturity: string;
  pricing_model: string;
  plan_id?: string | null;
  homepage_url?: string | null;
  status: string;
};

export default function PortalMarketplacePage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  async function load(query = q) {
    const res = await fetch(`/api/marketplace/listings?q=${encodeURIComponent(query)}`);
    const json = await res.json();
    setListings(json.data?.listings || []);
  }

  useEffect(() => {
    void load('');
  }, []);

  async function install(slug: string) {
    setBusy(slug);
    setMsg('');
    const res = await fetch('/api/marketplace/installs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg(json.error || 'Install failed');
      if (json.checkout) setMsg(`${json.error} → ${json.checkout}`);
      return;
    }
    setMsg(`Installed ${slug}`);
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">App Store</h1>
        <p className="text-sm text-muted-foreground mt-1">
          First-party and partner listings. Paid apps require a matching plan entitlement.
          Publishers: purchase Marketplace Publisher Seat.
        </p>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(q);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search apps"
          className="flex-1 rounded border px-3 py-2 text-sm bg-background"
        />
        <button type="submit" className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold">
          Search
        </button>
      </form>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="space-y-3">
        {listings.map((l) => (
          <div key={l.slug} className="rounded-xl border border-border p-4 flex flex-wrap gap-3 justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-medium">{l.name}</h2>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {l.maturity}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">{l.tagline}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {l.category} · {l.pricing_model}
                {l.plan_id ? ` · plan ${l.plan_id}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {l.homepage_url && (
                <Link href={l.homepage_url} className="text-sm text-signal underline">
                  Open
                </Link>
              )}
              <button
                type="button"
                disabled={busy === l.slug}
                onClick={() => void install(l.slug)}
                className="rounded border px-3 py-1.5 text-sm hover:bg-muted/50 disabled:opacity-50"
              >
                {busy === l.slug ? '…' : 'Install'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
