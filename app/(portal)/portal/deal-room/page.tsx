'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DEAL_ROOM_KINDS, dealRoomKindLabel, dealRoomStatusLabel } from '@/lib/deal-room/labels';
import type { DealRoomKind } from '@/lib/deal-room/types';

type Room = {
  id: string;
  slug: string;
  title: string;
  kind: string;
  status: string;
  amount_paise?: number | null;
  summary?: string | null;
  updated_at?: string;
  viewer_invite_status?: string;
  viewer_role?: string;
};

export default function DealRoomListPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [msg, setMsg] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    summary: '',
    kind: 'partner' as DealRoomKind,
    invites: '',
    seedClaims: false,
  });

  async function load() {
    const res = await fetch('/api/deal-room');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError(json.error || 'Could not load deal rooms');
      return;
    }
    setLoadError('');
    setRooms(json.data?.rooms || []);
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    return rooms.filter((room) => {
      if (kindFilter !== 'all' && room.kind !== kindFilter) return false;
      const hay = `${room.title} ${room.kind} ${room.status} ${room.summary || ''}`.toLowerCase();
      return !query || hay.includes(query.toLowerCase());
    });
  }, [rooms, query, kindFilter]);

  const pending = rooms.filter((room) => room.viewer_invite_status === 'pending');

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
      setMsg(json.error || 'Could not create the room');
      return;
    }
    if (json.data?.room?.id) {
      window.location.href = `/portal/deal-room/${json.data.room.id}/`;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Deal rooms</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Private rooms for partner, reseller, quote, procurement, and investor work. Invite people by email, record NDA acceptance, and keep documents with the deal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold"
        >
          {creating ? 'Close' : 'Open a room'}
        </button>
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        <Link href="/portal/partners/" className="text-signal underline">Partners</Link>
        <Link href="/portal/reseller/" className="text-signal underline">Reseller</Link>
        <Link href="/portal/data-room/" className="text-signal underline">Published claims</Link>
      </div>

      {pending.length > 0 && (
        <div className="rounded-xl border border-signal/30 bg-signal/10 p-4 space-y-2">
          <p className="text-sm font-medium">Invites waiting for you</p>
          {pending.map((room) => (
            <Link key={room.id} href={`/portal/deal-room/${room.id}/`} className="block text-sm text-signal underline">
              {room.title} · {dealRoomKindLabel(room.kind)}
            </Link>
          ))}
        </div>
      )}

      {creating && (
        <form onSubmit={create} className="rounded-xl border border-border p-4 space-y-4">
          <div>
            <p className="text-sm font-medium mb-2">What is this room for?</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {DEAL_ROOM_KINDS.map((kind) => (
                <button
                  key={kind.id}
                  type="button"
                  onClick={() => setForm({ ...form, kind: kind.id, seedClaims: kind.id === 'investor' ? true : form.seedClaims })}
                  className={`rounded-lg border px-3 py-2 text-left ${
                    form.kind === kind.id ? 'border-signal/50 bg-signal/10' : 'border-border hover:bg-muted/30'
                  }`}
                >
                  <p className="text-sm font-medium">{kind.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">{kind.summary}</p>
                </button>
              ))}
            </div>
          </div>
          <input
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Room name"
            className="w-full rounded border px-3 py-2 text-sm bg-background"
          />
          <textarea
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            placeholder="What should people know before they join?"
            rows={3}
            className="w-full rounded border px-3 py-2 text-sm bg-background"
          />
          <input
            value={form.invites}
            onChange={(e) => setForm({ ...form, invites: e.target.value })}
            placeholder="Invite emails, separated by commas"
            className="w-full rounded border px-3 py-2 text-sm bg-background"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.seedClaims || form.kind === 'investor'}
              onChange={(e) => setForm({ ...form, seedClaims: e.target.checked })}
            />
            Attach the published claims pack
          </label>
          <p className="text-xs text-muted-foreground">
            NDA acceptance is recorded in the room. This does not send a separate e-sign envelope.
          </p>
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create room'}
          </button>
        </form>
      )}

      {msg && <p className="text-sm text-red-500">{msg}</p>}
      {loadError && <p className="text-sm text-red-500">{loadError}</p>}

      <div className="grid md:grid-cols-2 gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search rooms"
          className="rounded border px-3 py-2 text-sm bg-background"
        />
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="rounded border px-3 py-2 text-sm bg-background"
        >
          <option value="all">All purposes</option>
          {DEAL_ROOM_KINDS.map((kind) => (
            <option key={kind.id} value={kind.id}>{kind.label}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            {rooms.length === 0 ? 'No deal rooms yet. Open one when you need a private place to share terms and files.' : 'No rooms match this filter.'}
          </p>
          {rooms.length === 0 && (
            <button type="button" onClick={() => setCreating(true)} className="rounded border px-3 py-1.5 text-sm">
              Open the first room
            </button>
          )}
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 gap-3">
          {filtered.map((room) => (
            <li key={room.id}>
              <Link
                href={`/portal/deal-room/${room.id}/`}
                className="block rounded-xl border border-border px-4 py-3 hover:bg-muted/30 h-full"
              >
                <div className="flex justify-between gap-3">
                  <span className="font-medium">{room.title}</span>
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {room.viewer_invite_status === 'pending' ? 'Invite pending' : dealRoomStatusLabel(room.status)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {dealRoomKindLabel(room.kind)}
                  {room.amount_paise != null ? ` · ₹${(room.amount_paise / 100).toLocaleString('en-IN')}` : ''}
                </p>
                {room.summary ? <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{room.summary}</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
