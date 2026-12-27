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

type Redeemed = {
  room: { id: string; title: string; nda_required: boolean; watermark: boolean };
  documents: Array<{ id: string; title: string }>;
  nda_accepted: boolean;
  notice?: string;
};

export default function PortalVdrPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState('');
  const [share, setShare] = useState('');
  const [busy, setBusy] = useState(false);
  const [redeemToken, setRedeemToken] = useState('');
  const [redeemed, setRedeemed] = useState<Redeemed | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docRoom, setDocRoom] = useState('');
  const [ownerDocs, setOwnerDocs] = useState<Array<{ id: string; title: string; created_at?: string }>>([]);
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

  async function redeemShare(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch(`/api/vdr/share?token=${encodeURIComponent(redeemToken.trim())}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setRedeemed(null);
      setMsg(json.error?.message || json.error || 'Could not redeem that share token');
      return;
    }
    setRedeemed(json.data as Redeemed);
  }

  async function acceptNda() {
    const res = await fetch('/api/vdr/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'accept_nda', token: redeemToken.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not record NDA acceptance');
      return;
    }
    setRedeemed(json.data as Redeemed);
  }

  async function uploadDoc(e: React.FormEvent) {
    e.preventDefault();
    const input = (e.target as HTMLFormElement).elements.namedItem('vdr-file') as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file || !docRoom) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const res = await fetch('/api/vdr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upload_document',
        room_id: docRoom,
        title: docTitle || file.name,
        content_base64: btoa(binary),
        content_type: file.type || 'application/octet-stream',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not upload the document');
      return;
    }
    setDocTitle('');
    setMsg('Document stored.');
    await loadOwnerDocs(docRoom);
  }

  async function loadOwnerDocs(roomId: string) {
    if (!roomId) {
      setOwnerDocs([]);
      return;
    }
    const res = await fetch(`/api/vdr?room_id=${encodeURIComponent(roomId)}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setOwnerDocs([]);
      return;
    }
    setOwnerDocs(json.data?.documents || []);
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
      <p className="text-xs text-text-muted-v4">
        First-party VaultVDR rooms with NDA-gated share tokens. This is not a certified government VDR.
      </p>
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
      <form onSubmit={uploadDoc} className="flex flex-wrap gap-2">
        <select
          value={docRoom}
          onChange={(e) => {
            setDocRoom(e.target.value);
            void loadOwnerDocs(e.target.value);
          }}
          className="rounded border border-hairline bg-background px-3 py-2 text-sm"
        >
          <option value="">Room for upload</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.title}
            </option>
          ))}
        </select>
        <input
          value={docTitle}
          onChange={(e) => setDocTitle(e.target.value)}
          placeholder="Document title"
          className="min-w-[12rem] rounded border border-hairline bg-background px-3 py-2 text-sm"
        />
        <input name="vdr-file" type="file" className="text-sm" />
        <ConsoleBtn type="submit">Upload document</ConsoleBtn>
      </form>
      <form onSubmit={redeemShare} className="flex flex-wrap gap-2">
        <input
          value={redeemToken}
          onChange={(e) => setRedeemToken(e.target.value)}
          placeholder="Redeem share token"
          className="min-w-[16rem] flex-1 rounded border border-hairline bg-background px-3 py-2 text-sm"
        />
        <ConsoleBtn type="submit">Redeem share</ConsoleBtn>
      </form>
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      {share ? (
        <p className="break-all rounded border border-hairline bg-muted/20 p-2 font-mono text-xs">
          Share token (copy once): {share}
        </p>
      ) : null}
      {redeemed ? (
        <div className="space-y-2 rounded border border-hairline p-3 text-sm">
          <p className="font-medium">{redeemed.room.title}</p>
          {redeemed.room.watermark ? (
            <p className="text-xs text-text-muted-v4">Watermark enforced on this share view.</p>
          ) : null}
          {redeemed.notice ? <p className="text-xs text-text-muted-v4">{redeemed.notice}</p> : null}
          {redeemed.room.nda_required && !redeemed.nda_accepted ? (
            <ConsoleBtn type="button" onClick={() => void acceptNda()}>
              Accept NDA to view documents
            </ConsoleBtn>
          ) : (
            <ul className="list-disc pl-5 text-xs">
              {redeemed.documents.map((doc) => (
                <li key={doc.id}>
                  <a
                    className="underline"
                    href={`/api/vdr/share?token=${encodeURIComponent(redeemToken.trim())}&document_id=${encodeURIComponent(doc.id)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {doc.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {ownerDocs.length > 0 ? (
        <ul className="divide-y divide-hairline rounded border border-hairline text-sm">
          {ownerDocs.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                {doc.title}
                <span className="ml-2 text-[11px] text-text-muted-v4">
                  {doc.created_at ? new Date(doc.created_at).toLocaleString('en-IN') : ''}
                </span>
              </span>
              <a
                className="text-xs text-signal underline"
                href={`/api/vdr/?room_id=${encodeURIComponent(docRoom)}&document_id=${encodeURIComponent(doc.id)}`}
              >
                Download
              </a>
            </li>
          ))}
        </ul>
      ) : docRoom ? (
        <p className="text-xs text-text-muted-v4">No documents in this room yet.</p>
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
              <div className="flex flex-wrap gap-2">
                {room.status === 'active' ? (
                  <ConsoleBtn type="button" onClick={() => mintShare(room.id)}>
                    Mint share link
                  </ConsoleBtn>
                ) : null}
                <ConsoleBtn
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/vdr', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: room.status === 'closed' ? 'reopen_room' : 'close_room',
                        room_id: room.id,
                      }),
                    });
                    const json = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setMsg(json.error?.message || json.error || 'Could not update the room');
                      return;
                    }
                    await load();
                  }}
                >
                  {room.status === 'closed' ? 'Reopen room' : 'Close room'}
                </ConsoleBtn>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ProductConsole>
  );
}
