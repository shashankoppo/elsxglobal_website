'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { getActivePlans } from '@/lib/platform/plan-registry';
import { useAdmin } from '../layout-client';

type Listing = {
  id?: string;
  slug?: string;
  name?: string;
  status?: string;
  maturity?: string;
  visibility?: string;
  tagline?: string | null;
  pricing_model?: string;
};

export default function AdminMarketplacePage() {
  const adminCtx = useAdmin();
  const canWrite = Boolean(
    adminCtx?.admin?.permissions?.includes('admin.plans.write') || adminCtx?.admin?.role === 'master',
  );
  const [msg, setMsg] = useState('');
  const [listings, setListings] = useState<Listing[]>([]);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Listing | null>(null);
  const [form, setForm] = useState({
    planId: 'cdn-starter',
    amountInr: '9999',
    listingId: '',
    buyerUserId: '',
    terms: '',
  });

  async function load() {
    const [listRes, offerRes] = await Promise.all([
      adminFetch('marketplace-list-listings', { limit: 500 }),
      adminFetch('marketplace-list-private-offers', { limit: 500 }),
    ]);
    const listJson = await listRes.json().catch(() => ({}));
    const offerJson = await offerRes.json().catch(() => ({}));
    if (!listRes.ok || !offerRes.ok) {
      setListings([]);
      setOffers([]);
      setMsg(
        (listJson as { error?: string }).error ||
          (offerJson as { error?: string }).error ||
          'Marketplace inventory could not be loaded'
      );
      return;
    }
    setListings((listJson as { listings?: Listing[] }).listings || []);
    setOffers((offerJson as { offers?: Array<Record<string, unknown>> }).offers || []);
  }

  async function syncSeeds() {
    if (!canWrite) return;
    if (!window.confirm('Sync first-party marketplace listings from the registry?')) return;
    const syncRes = await adminFetch('marketplace-sync-seeds', {});
    const syncJson = await syncRes.json().catch(() => ({}));
    if (!syncRes.ok) {
      setMsg((syncJson as { error?: string }).error || 'Seed sync failed');
      return;
    }
    setMsg(`Synced ${syncJson.upserted ?? 0} first-party listings`);
    await load();
  }

  useEffect(() => {
    void load();
  }, []);

  async function createOffer() {
    setBusy(true);
    const res = await adminFetch('marketplace-create-private-offer', {
      planId: form.planId,
      amountPaise: Math.round(Number(form.amountInr) * 100),
      listingId: form.listingId || null,
      buyerUserId: form.buyerUserId || null,
      terms: form.terms || null,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed');
      return;
    }
    setMsg(`Offer created · ${(json as { checkoutHref?: string }).checkoutHref || ''}`);
    await load();
  }

  async function saveListing() {
    if (!edit?.id || String(edit.id).startsWith('seed:')) {
      setMsg('Sync seeds so the listing has a DB id before editing status');
      return;
    }
    setBusy(true);
    const res = await adminFetch('marketplace-update-listing', {
      id: edit.id,
      status: edit.status,
      maturity: edit.maturity,
      visibility: edit.visibility,
      tagline: edit.tagline,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    setMsg(`Updated ${edit.slug}`);
    setEdit(null);
    await load();
  }

  const deskMarketplaceListings = useAutoDesk(listings, 'marketplace-listings', { source: listings });
  const deskMarketplaceOffers = useAutoDesk(offers, 'marketplace-offers', { source: offers, local: true });
  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Marketplace / Modules</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Sync catalog, review/publish listings, create private offers. Customer CTA is Enable module — not a package
          download.
        </p>
        {canWrite ? (
          <button
            type="button"
            onClick={() => void syncSeeds()}
            className="mt-3 rounded border border-border px-3 py-1.5 text-sm hover:bg-muted/40"
          >
            Sync registry seeds
          </button>
        ) : null}
      </div>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="font-medium">Private offer</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          <select
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.planId}
            onChange={(e) => setForm({ ...form, planId: e.target.value })}
          >
            {getActivePlans().map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} ({plan.id})
              </option>
            ))}
          </select>
          <input
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.amountInr}
            onChange={(e) => setForm({ ...form, amountInr: e.target.value })}
            placeholder="amount INR"
          />
          <select
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.listingId}
            onChange={(e) => setForm({ ...form, listingId: e.target.value })}
          >
            <option value="">Listing (optional)</option>
            {listings
              .filter((row) => row.id && !String(row.id).startsWith('seed:'))
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name || row.slug || row.id}
                </option>
              ))}
          </select>
          <AdminUserPicker
            value={form.buyerUserId}
            onChange={(id) => setForm({ ...form, buyerUserId: id })}
            placeholder="Buyer email or UUID (optional)"
          />
        </div>
        <textarea
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          rows={2}
          value={form.terms}
          onChange={(e) => setForm({ ...form, terms: e.target.value })}
          placeholder="Terms"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void createOffer()}
          className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
        >
          Create private offer
        </button>
      </div>

      {edit && (
        <div className="rounded-xl border border-signal/40 p-4 space-y-2">
          <h2 className="font-medium">Review / edit · {edit.slug}</h2>
          <div className="grid sm:grid-cols-3 gap-2">
            <select
              className="rounded border px-2 py-1.5 text-sm bg-background"
              value={edit.status || 'draft'}
              onChange={(e) => setEdit({ ...edit, status: e.target.value })}
            >
              {['draft', 'in_review', 'published', 'rejected', 'archived'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              className="rounded border px-2 py-1.5 text-sm bg-background"
              value={edit.maturity || 'beta'}
              onChange={(e) => setEdit({ ...edit, maturity: e.target.value })}
            >
              {['ga', 'beta', 'alpha', 'roadmap'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              className="rounded border px-2 py-1.5 text-sm bg-background"
              value={edit.visibility || 'public'}
              onChange={(e) => setEdit({ ...edit, visibility: e.target.value })}
            >
              {['public', 'unlisted', 'private'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <input
            className="w-full rounded border px-2 py-1.5 text-sm bg-background"
            value={edit.tagline || ''}
            onChange={(e) => setEdit({ ...edit, tagline: e.target.value })}
            placeholder="Tagline"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveListing()}
              className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
            >
              Save listing
            </button>
            <button type="button" onClick={() => setEdit(null)} className="rounded border px-3 py-1.5 text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div>
        <h2 className="font-medium mb-2">Listings ({listings.length})</h2>
        <AutoToolbar desk={deskMarketplaceListings} />
        <ul className="text-sm space-y-2 max-h-80 overflow-auto">
          {deskMarketplaceListings.visible.map((l) => (
            <li
              key={String(l.id || l.slug)}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2"
            >
              <span className="font-mono text-xs">
                {String(l.slug)} · {String(l.status)} · {String(l.maturity)} · {String(l.visibility || 'public')}
              </span>
              <button
                type="button"
                className="text-xs text-signal underline"
                onClick={() => setEdit({ ...l })}
              >
                Review
              </button>
            </li>
          ))}
        </ul>
        <DeskPager desk={deskMarketplaceListings} />
      </div>

      <div>
        <h2 className="font-medium mb-2">Private offers ({offers.length})</h2>
        <AutoToolbar desk={deskMarketplaceOffers} />
        <ul className="text-sm space-y-1 max-h-48 overflow-auto">
          {deskMarketplaceOffers.visible.map((o) => (
            <li key={String(o.id)} className="font-mono text-xs">
              {String(o.id).slice(0, 8)} · {String(o.status)} · ₹
              {(Number(o.amount_paise || 0) / 100).toLocaleString('en-IN')}
            </li>
          ))}
        </ul>
        <DeskPager desk={deskMarketplaceOffers} />
      </div>
    </div>
  );
}
