'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { useAccountLicense } from '@/components/console/useAccountLicense';

type Room = {
  id: string;
  title: string;
  nda_required: boolean;
  watermark: boolean;
  status: string;
  created_at: string;
};

export default function PortalVdrPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState('');
  const [share, setShare] = useState('');
  const [busy, setBusy] = useState(false);
  const license = useAccountLicense('vdr');

  const load = useCallback(async () => {
    const res = await fetch('/api/vdr');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not load VaultVDR rooms');
      return;
    }
    setRooms(json.data?.rooms || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/vdr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_room', title }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not create the room');
      return;
    }
    setTitle('');
    await load();
  }

  async function mintShare(roomId: string) {
    setShare('');
    const res = await fetch('/api/vdr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'share', room_id: roomId, expires_hours: 72 }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not mint a share link');
      return;
    }
    setShare(json.data?.share?.token || '');
  }

  return (
    <ProductConsole
      deskId="vdr"
      metrics={[
        { label: 'Rooms', value: rooms.length },
        { label: 'Watermark', value: rooms.filter((r) => r.watermark).length, tone: 'good' },
        { label: 'NDA', value: rooms.filter((r) => r.nda_required).length },
      ]}
      license={license === undefined ? undefined : license}
    >
      <form onSubmit={createRoom} className="flex flex-wrap gap-2">
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Room title"
          className="min-w-[16rem] flex-1 rounded border border-hairline bg-background px-3 py-2 text-sm"
        />
        <ConsoleBtn type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create room'}
        </ConsoleBtn>
      </form>
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      {share ? (
        <p className="break-all rounded border border-hairline bg-muted/20 p-2 font-mono text-xs">
          Share token (copy once): {share}
        </p>
      ) : null}
      {rooms.length === 0 ? (
        <ConsoleEmpty title="No VaultVDR rooms yet" hint="Create a room to issue watermarked, NDA-gated share links." />
      ) : (
        <ul className="divide-y divide-hairline rounded border border-hairline">
          {rooms.map((room) => (
            <li key={room.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
              <div>
                <p className="text-sm font-medium">{room.title}</p>
                <p className="text-[11px] text-text-muted-v4">
                  {room.status} · {room.watermark ? 'Watermark on' : 'Watermark off'} ·{' '}
                  {room.nda_required ? 'NDA required' : 'NDA optional'}
                </p>
              </div>
              <ConsoleBtn type="button" onClick={() => mintShare(room.id)}>
                Mint share link
              </ConsoleBtn>
            </li>
          ))}
        </ul>
      )}
    </ProductConsole>
  );
}
