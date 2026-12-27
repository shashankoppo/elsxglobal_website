'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DEAL_ROOM_KINDS, dealRoomKindLabel, dealRoomStatusLabel } from '@/lib/deal-room/labels';
import type { DealRoomKind } from '@/lib/deal-room/types';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { useAccountLicense } from '@/components/console/useAccountLicense';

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
  const license = useAccountLicense('deal_room');
  const [partnerDesk, setPartnerDesk] = useState(false);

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
    void fetch('/api/portal/partner-ops')
      .then((res) => res.json().catch(() => ({})))
      .then((json) => {
        const open = ((json as { data?: { openPrograms?: string[] } }).data?.openPrograms || []).length > 0;
        setPartnerDesk(open);
      })
      .catch(() => setPartnerDesk(false));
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
    <ProductConsole
      deskId="deal_room"
      license={
        license === undefined
          ? undefined
          : partnerDesk && license?.allowed !== true
            ? { product: 'deal_room', status: 'partner desk', allowed: true }
            : license
      }
      metrics={[
        { label: 'Rooms', value: rooms.length },
        { label: 'Pending invites', value: pending.length, tone: pending.length ? 'warn' : 'default' },
      ]}
      actions={
        <ConsoleBtn type="button" variant="primary" onClick={() => setCreating((v) => !v)}>
          {creating ? 'Close' : 'Open a room'}
        </ConsoleBtn>
      }
    >

      <div className="flex flex-wrap gap-3 text-xs">
        <Link href="/portal/partners/" className="text-signal underline">Partners</Link>
        <Link href="/portal/reseller/" className="text-signal underline">Reseller</Link>
        <Link href="/portal/partners/ops/" className="text-signal underline">Partner operations</Link>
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
            Creating a room needs a deal-room license or an approved partner desk. A marketplace hosting plan is not the gate.
            NDA acceptance is recorded in the room. This does not send a separate e-sign envelope.
          </p>
          <p className="text-xs text-muted-foreground">
            Attach the published claims pack only when the room needs those figures.{' '}
            <Link href="/portal/data-room/" className="text-signal underline">
              Open the claims pack
            </Link>
            .
          </p>
          <ConsoleBtn type="submit" variant="primary" disabled={busy}>
            {busy ? 'Creating…' : 'Create room'}
          </ConsoleBtn>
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
        <ConsoleEmpty
          title={rooms.length === 0 ? 'No deal rooms yet' : 'No rooms match this filter'}
          hint={
            rooms.length === 0
              ? 'Open one when you need a private place to share terms and files.'
              : 'Clear search or purpose to see the rest of the inventory.'
          }
          action={
            rooms.length === 0 ? (
              <ConsoleBtn type="button" onClick={() => setCreating(true)}>
                Open the first room
              </ConsoleBtn>
            ) : undefined
          }
        />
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
    </ProductConsole>
  );
}
