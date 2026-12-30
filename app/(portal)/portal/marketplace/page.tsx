'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CTA,
  MARKETPLACE_STOREFRONT,
  maturityBadge,
} from '@/lib/marketplace/honesty';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'integration-apps';

type Listing = {
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  category: string;
  maturity: string;
  pricing_model: string;
  plan_id?: string | null;
  homepage_url?: string | null;
  install_kind?: string;
  status: string;
};

type InstallRow = {
  id: string;
  listing_id: string;
  status: string;
  installed_at: string;
  listing?: {
    slug: string;
    name: string;
    tagline?: string | null;
    maturity?: string;
    homepage_url?: string | null;
    category?: string;
  } | null;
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
  const [category, setCategory] = useState('');
  const [msg, setMsg] = useState('');
  const [checkoutHref, setCheckoutHref] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const enabledSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const i of installs) {
      if (i.listing?.slug) set.add(i.listing.slug);
    }
    return set;
  }, [installs]);

  async function loadListings(query = q, cat = category) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (cat) params.set('category', cat);
    const res = await fetch(`/api/marketplace/listings?${params}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setListings([]);
      setMsg(json.error?.message || json.error || 'Marketplace listings could not be loaded');
      return;
    }
    setListings(json.data?.listings || []);
  }

  async function loadInstalls() {
    const res = await fetch('/api/marketplace/installs');
    if (!res.ok) return;
    const json = await res.json();
    setInstalls(json.data?.installs || []);
  }

  useDeskSync({
    path: '/portal/marketplace',
    onRemoteChange: () => {
      void loadListings(q, category);
      void loadInstalls();
    },
  });

  useEffect(() => {
    void loadListings('', '');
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
      setCheckoutHref(typeof json.checkout === 'string' ? json.checkout : null);
      return;
    }
    setCheckoutHref(null);
    setMsg(MARKETPLACE_CTA.success(slug));
    void loadInstalls();
  }

  async function disableModule(slug: string) {
    setBusy(`off:${slug}`);
    setMsg('');
    const res = await fetch('/api/marketplace/installs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, action: 'uninstall' }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg(json.error || MARKETPLACE_CTA.disableFailure);
      return;
    }
    setMsg(MARKETPLACE_CTA.disabled(slug));
    void loadInstalls();
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">{MARKETPLACE_STOREFRONT.title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{MARKETPLACE_STOREFRONT.subtitle}</p>
        <div className="mt-3 space-y-2">
          <ProviderStatusBanner
            connected={listings.length > 0 || installs.length > 0}
            provider="Marketplace"
            detail="Enable writes an account entitlement. Listings stay empty when none are published."
          />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
          <div className="grid gap-2 sm:grid-cols-2">
            <HonestMeter label="Listings" value={listings.length} />
            <HonestMeter label="Enabled" value={installs.length} />
          </div>
        </div>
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
          {' · '}
          <Link href="/docs/api" className="text-signal underline">
            API manual
          </Link>
        </p>
      </div>

      {installs.length > 0 && (
        <div className="rounded-xl border border-border p-4 space-y-3">
          <h2 className="text-sm font-medium">Enabled on this account</h2>
          <ul className="space-y-2">
            {installs.map((i) => {
              const slug = i.listing?.slug || '';
              const name = i.listing?.name || i.listing_id.slice(0, 8) + '…';
              return (
                <li
                  key={i.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-border/60 pb-2 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{name}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.status}
                      {i.listing?.category ? ` · ${i.listing.category}` : ''}
                      {' · '}
                      {new Date(i.installed_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {i.listing?.homepage_url && (
                      <Link href={i.listing.homepage_url} className="text-xs text-signal underline">
                        Open
                      </Link>
                    )}
                    {slug && (
                      <button
                        type="button"
                        disabled={busy === `off:${slug}`}
                        onClick={() => void disableModule(slug)}
                        className="rounded border px-2 py-1 text-xs hover:bg-muted/50 disabled:opacity-50"
                      >
                        {busy === `off:${slug}` ? MARKETPLACE_CTA.disabling : MARKETPLACE_CTA.disable}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {MARKETPLACE_CATEGORIES.map((c) => (
          <button
            key={c.id || 'all'}
            type="button"
            onClick={() => {
              setCategory(c.id);
              void loadListings(q, c.id);
            }}
            className={`rounded-full border px-3 py-1 text-xs ${
              category === c.id
                ? 'bg-signal/15 border-signal/40 text-foreground'
                : 'border-border text-muted-foreground hover:bg-muted/40'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void loadListings(q, category);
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

      {(msg || checkoutHref) && (
        <p className="text-sm text-muted-foreground">
          {msg}
          {checkoutHref && (
            <>
              {' '}
              <Link href={checkoutHref} className="text-signal underline font-medium">
                Purchase plan, then enable
              </Link>
            </>
          )}
        </p>
      )}

      <div className="space-y-3">
        {listings.map((l) => {
          const badge = maturityBadge(l.maturity);
          const canEnable = l.maturity !== 'roadmap';
          const isEnabled = enabledSlugs.has(l.slug);
          const isOpen = expanded === l.slug;
          return (
            <div key={l.slug} className="rounded-xl border border-border p-4 space-y-3">
              <div className="flex flex-wrap gap-3 justify-between">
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
                    {isEnabled && (
                      <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border border-signal/30 bg-signal/10 text-signal">
                        Enabled
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">{l.tagline}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {l.category} · {l.pricing_model}
                    {l.install_kind ? ` · ${l.install_kind}` : ''}
                    {l.plan_id ? ` · plan ${l.plan_id}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : l.slug)}
                    className="text-sm text-muted-foreground underline"
                  >
                    {isOpen ? 'Hide' : 'Details'}
                  </button>
                  {l.homepage_url && (
                    <Link href={l.homepage_url} className="text-sm text-signal underline">
                      Docs
                    </Link>
                  )}
                  {isEnabled ? (
                    <button
                      type="button"
                      disabled={busy === `off:${l.slug}`}
                      onClick={() => void disableModule(l.slug)}
                      className="rounded border px-3 py-1.5 text-sm hover:bg-muted/50 disabled:opacity-50"
                    >
                      {busy === `off:${l.slug}` ? MARKETPLACE_CTA.disabling : MARKETPLACE_CTA.disable}
                    </button>
                  ) : (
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
                  )}
                </div>
              </div>
              {isOpen && (
                <div className="text-sm text-muted-foreground border-t border-border pt-3 space-y-1">
                  <p>{l.description || l.tagline || 'No detailed description published.'}</p>
                  <p className="text-xs">
                    Enable grants the account entitlement. Queue panel stack is the SSH path on a VPS you already own.
                  </p>
                </div>
              )}
            </div>
          );
        })}
        {listings.length === 0 && (
          <p className="text-sm text-muted-foreground">No modules match this search.</p>
        )}
      </div>
    </div>
  );
}
