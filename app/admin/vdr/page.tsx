'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminProductHeader } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';

type Room = {
  id: string;
  owner_user_id: string;
  title: string;
  nda_required: boolean;
  watermark: boolean;
  status: string;
  created_at: string;
};

export default function AdminVdrPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [msg, setMsg] = useState('');
  const [query, setQuery] = useState('');
  const queryRef = useRef(query);
  queryRef.current = query;

  const load = useCallback(async (q?: string) => {
    const res = await adminFetch('list-vdr-rooms', { q: q ?? queryRef.current });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Could not load VaultVDR rooms');
      return;
    }
    setRooms((json as { rooms?: Room[] }).rooms || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const deskVdr = useAutoDesk(rooms, 'vdr', { source: rooms });
  return (
    <div className="space-y-4 p-4 md:p-6">
      <AdminProductHeader
        title="VaultVDR"
        description="Staff inventory of first-party data rooms. This desk lists stored rooms only; it does not claim a live third-party VDR fleet."
      />
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search room title, owner, or status"
          className="w-full max-w-md rounded border border-hairline bg-background px-2 py-1.5 text-sm"
        />
        <button type="submit" className="rounded border border-hairline px-3 py-1.5 text-sm">Search</button>
      </form>
      {rooms.length === 0 && !msg ? (
        <ConsoleEmpty title={query ? 'No VaultVDR rooms match this search' : 'No VaultVDR rooms'} hint="Customer-created rooms appear here after the first-party VDR migration is applied." />
      ) : rooms.length === 0 ? null : (
        <>
        <AutoToolbar desk={deskVdr} noSearch />
        <ul className="divide-y divide-hairline rounded border border-hairline">
          {deskVdr.visible.map((room) => (
            <li key={room.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
              <div>
                <p className="text-sm font-medium">{room.title}</p>
                <p className="text-[11px] text-text-muted-v4">
                  {room.status} · {room.watermark ? 'Watermark' : 'No watermark'} · {room.nda_required ? 'NDA' : 'Open'} · owner{' '}
                  <a className="underline" href={`/admin/users/?user=${encodeURIComponent(room.owner_user_id)}`}>{room.owner_user_id.slice(0, 8)}</a>
                </p>
              </div>
              <ConsoleBtn
                type="button"
                onClick={async () => {
                  const next = room.status === 'closed' ? 'active' : 'closed';
                  if (!window.confirm(`${next === 'closed' ? 'Close' : 'Reopen'} ${room.title}?`)) return;
                  const res = await adminFetch('update-vdr-room-status', { id: room.id, status: next });
                  const json = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    setMsg((json as { error?: string }).error || 'Could not update the room');
                    return;
                  }
                  await load();
                }}
              >
                {room.status === 'closed' ? 'Reopen' : 'Close'}
              </ConsoleBtn>
            </li>
          ))}
        </ul>
        <DeskPager desk={deskVdr} />
        </>
      )}
    </div>
  );
}
