'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MARKETPLACE_CTA,
  MARKETPLACE_STOREFRONT,
  maturityBadge,
} from '@/lib/marketplace/honesty';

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

type InstallRow = {
  id: string;
  listing_id: string;
  status: string;
  installed_at: string;
};

const maturityClass: Record<string, string> = {
  ga: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
  beta: 'bg-amber-500/10 text-amber-700 border-amber-500/30',
  alpha: 'bg-orange-500/10 text-orange-700 border-orange-500/30',
  roadmap: 'bg-muted text-muted-foreground border-border',
};

export default function PortalMarketplacePage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [installs, setInstalls] = useState<InstallRow[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  async function loadListings(query = q) {
    const res = await fetch(`/api/marketplace/listings?q=${encodeURIComponent(query)}`);
    const json = await res.json();
    setListings(json.data?.listings || []);
  }

  async function loadInstalls() {
    const res = await fetch('/api/marketplace/installs');
    if (!res.ok) return;
    const json = await res.json();
    setInstalls(json.data?.installs || []);
  }

  useEffect(() => {
    void loadListings('');
    void loadInstalls();
  }, []);

  async function enableModule(slug: string) {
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
      setMsg(json.error || MARKETPLACE_CTA.failure);
      if (json.checkout) setMsg(`${json.error} → ${json.checkout}`);
      return;
    }
    setMsg(MARKETPLACE_CTA.success(slug));
    void loadInstalls();
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">{MARKETPLACE_STOREFRONT.title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{MARKETPLACE_STOREFRONT.subtitle}</p>
        <p className="text-xs mt-2">
          <Link href="/vaulthost/kb/marketplace-enable-modules" className="text-signal underline">
            How enabling works
          </Link>
          {' · '}
          <Link href="/portal/deploy" className="text-signal underline">
            Queue panel stack (SSH)
          </Link>
          {' · '}
          <Link href="/portal/manage" className="text-signal underline">
            Manage apps directory
          </Link>
        </p>
      </div>

      {installs.length > 0 && (
        <div className="rounded-xl border border-border p-4 space-y-2">
          <h2 className="text-sm font-medium">Enabled on this account</h2>
          <ul className="text-xs text-muted-foreground space-y-1">
            {installs.map((i) => (
              <li key={i.id} className="font-mono">
                {i.listing_id.slice(0, 8)}… · {i.status} · {new Date(i.installed_at).toLocaleDateString()}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void loadListings(q);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={MARKETPLACE_STOREFRONT.searchPlaceholder}
          className="flex-1 rounded border px-3 py-2 text-sm bg-background"
        />
        <button type="submit" className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold">
          Search
        </button>
      </form>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="space-y-3">
        {listings.map((l) => {
          const badge = maturityBadge(l.maturity);
          const canEnable = l.maturity !== 'roadmap';
          return (
            <div
              key={l.slug}
              className="rounded-xl border border-border p-4 flex flex-wrap gap-3 justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-medium">{l.name}</h2>
                  <span
                    title={badge.hint}
                    className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border ${
                      maturityClass[badge.tone] || maturityClass.beta
                    }`}
                  >
                    {badge.label}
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
                    Docs
                  </Link>
                )}
                <button
                  type="button"
                  disabled={!canEnable || busy === l.slug}
                  onClick={() => void enableModule(l.slug)}
                  className="rounded border px-3 py-1.5 text-sm hover:bg-muted/50 disabled:opacity-50"
                >
                  {busy === l.slug
                    ? MARKETPLACE_CTA.busy
                    : canEnable
                      ? MARKETPLACE_CTA.idle
                      : 'Coming soon'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
