'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

export default function AdminMarketplacePage() {
  const [msg, setMsg] = useState('');
  const [listings, setListings] = useState<Array<Record<string, unknown>>>([]);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    planId: 'cdn-starter',
    amountInr: '9999',
    listingId: '',
    buyerUserId: '',
    terms: '',
  });

  async function load() {
    const [syncRes, listRes, offerRes] = await Promise.all([
      adminFetch('marketplace-sync-seeds', {}),
      adminFetch('marketplace-list-listings', { limit: 100 }),
      adminFetch('marketplace-list-private-offers', { limit: 50 }),
    ]);
    const syncJson = await syncRes.json().catch(() => ({}));
    const listJson = await listRes.json().catch(() => ({}));
    const offerJson = await offerRes.json().catch(() => ({}));
    setListings((listJson as { listings?: Array<Record<string, unknown>> }).listings || []);
    setOffers((offerJson as { offers?: Array<Record<string, unknown>> }).offers || []);
    if (syncJson.upserted != null) {
      setMsg(`Synced ${syncJson.upserted} first-party listings`);
    }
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

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Marketplace / Modules</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Sync first-party catalog, review DB listings, create private offers (quote-backed). Customer CTA is Enable
          module (entitlement upsert) — not a package download. See KB marketplace-enable-modules.
        </p>
      </div>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="font-medium">Private offer</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          <input
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.planId}
            onChange={(e) => setForm({ ...form, planId: e.target.value })}
            placeholder="plan_id"
          />
          <input
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.amountInr}
            onChange={(e) => setForm({ ...form, amountInr: e.target.value })}
            placeholder="amount INR"
          />
          <input
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.listingId}
            onChange={(e) => setForm({ ...form, listingId: e.target.value })}
            placeholder="listing uuid (optional)"
          />
          <input
            className="rounded border px-2 py-1.5 text-sm bg-background"
            value={form.buyerUserId}
            onChange={(e) => setForm({ ...form, buyerUserId: e.target.value })}
            placeholder="buyer user uuid (optional)"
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

      <div>
        <h2 className="font-medium mb-2">Listings ({listings.length})</h2>
        <ul className="text-sm space-y-1 max-h-64 overflow-auto">
          {listings.map((l) => (
            <li key={String(l.id || l.slug)} className="font-mono text-xs">
              {String(l.slug)} · {String(l.status)} · {String(l.maturity)}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="font-medium mb-2">Private offers ({offers.length})</h2>
        <ul className="text-sm space-y-1 max-h-48 overflow-auto">
          {offers.map((o) => (
            <li key={String(o.id)} className="font-mono text-xs">
              {String(o.id).slice(0, 8)} · {String(o.status)} · ₹
              {(Number(o.amount_paise || 0) / 100).toLocaleString('en-IN')}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
