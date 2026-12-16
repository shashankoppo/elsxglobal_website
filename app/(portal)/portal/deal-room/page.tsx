'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Room = {
  id: string;
  slug: string;
  title: string;
  kind: string;
  status: string;
  amount_paise?: number | null;
  summary?: string | null;
  updated_at?: string;
};

export default function DealRoomListPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    summary: '',
    kind: 'partner',
    invites: '',
    seedClaims: false,
  });

  async function load() {
    const res = await fetch('/api/deal-room');
    const json = await res.json();
    setRooms(json.data?.rooms || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/deal-room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: form.title,
        summary: form.summary,
        kind: form.kind,
        invite_emails: form.invites
          .split(/[,;\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        seed_claims: form.seedClaims || form.kind === 'investor',
      }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg(json.error || 'Create failed');
      return;
    }
    setForm({ title: '', summary: '', kind: 'partner', invites: '', seedClaims: false });
    await load();
    if (json.data?.room?.id) {
      window.location.href = `/portal/deal-room/${json.data.room.id}`;
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Deal rooms</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Universal collaboration rooms for partner, reseller, quote, marketplace, and investor
          deals. NDA acceptance is recorded here; e-sign is not bundled.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Related:{' '}
          <Link href="/portal/partners" className="text-signal underline">
            Partners
          </Link>
          {' · '}
          <Link href="/portal/reseller" className="text-signal underline">
            Reseller
          </Link>
          {' · '}
          <Link href="/portal/partners/settings" className="text-signal underline">
            Collaboration settings
          </Link>
          {' · '}
          <Link href="/portal/data-room" className="text-signal underline">
            Public claims data room
          </Link>
        </p>
      </div>

      <form onSubmit={create} className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="font-medium text-sm">Open a room</h2>
        <input
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Deal title"
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <textarea
          value={form.summary}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
          placeholder="Summary (optional)"
          rows={2}
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <select
          value={form.kind}
          onChange={(e) => setForm({ ...form, kind: e.target.value })}
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        >
          <option value="partner">Partner</option>
          <option value="reseller">Reseller</option>
          <option value="infra">Infra collaboration</option>
          <option value="delivery">Delivery</option>
          <option value="sales_quote">Sales quote</option>
          <option value="marketplace">Marketplace</option>
          <option value="investor">Investor</option>
          <option value="procurement">Procurement</option>
          <option value="general">General</option>
        </select>
        <input
          value={form.invites}
          onChange={(e) => setForm({ ...form, invites: e.target.value })}
          placeholder="Invite emails (comma-separated)"
          className="w-full rounded border px-3 py-2 text-sm bg-background"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.seedClaims}
            onChange={(e) => setForm({ ...form, seedClaims: e.target.checked })}
          />
          Seed published claims pack
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Create deal room
        </button>
      </form>

      {msg && <p className="text-sm text-red-500">{msg}</p>}

      <ul className="space-y-2">
        {rooms.map((r) => (
          <li key={r.id}>
            <Link
              href={`/portal/deal-room/${r.id}`}
              className="block rounded-xl border border-border px-4 py-3 hover:bg-muted/30"
            >
              <div className="flex justify-between gap-3">
                <span className="font-medium">{r.title}</span>
                <span className="text-[10px] uppercase text-muted-foreground">
                  {r.status}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {r.kind}
                {r.amount_paise != null
                  ? ` · ₹${(r.amount_paise / 100).toLocaleString('en-IN')}`
                  : ''}
              </p>
            </Link>
          </li>
        ))}
        {!rooms.length && (
          <li className="text-sm text-muted-foreground">No deal rooms yet.</li>
        )}
      </ul>
    </div>
  );
}
