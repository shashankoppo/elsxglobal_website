'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminProductHeader } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';

type Room = Record<string, unknown>;

export default function AdminDealRoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ title: '', kind: 'general', summary: '' });

  const load = useCallback(async () => {
    const res = await adminFetch('list-deal-rooms', { limit: 100 });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Load failed — redeploy for migrations');
      return;
    }
    setRooms((json as { rooms?: Room[] }).rooms || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    setBusy('create');
    setMsg('');
    const res = await adminFetch('create-deal-room', {
      title: form.title,
      kind: form.kind,
      summary: form.summary || null,
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Create failed');
      return;
    }
    setForm({ title: '', kind: 'general', summary: '' });
    setMsg('Room created');
    await load();
  }

  async function setStatus(roomId: string, status: string) {
    setBusy(`st:${roomId}`);
    setMsg('');
    const res = await adminFetch('update-deal-room-status', { roomId, status });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Status update failed');
      return;
    }
    setMsg(`Status → ${status}`);
    await load();
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <AdminProductHeader
        title="Deal rooms"
        description="Staff inventory of partner, reseller, quote, and marketplace rooms. Customers create rooms in the portal; close or archive here when needed."
      />
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <form onSubmit={createRoom} className="rounded-xl border border-border p-4 space-y-2">
        <h2 className="text-sm font-medium">Create room</h2>
        <input
          required
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <select
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          value={form.kind}
          onChange={(e) => setForm({ ...form, kind: e.target.value })}
        >
          {['general', 'partner', 'reseller', 'infra', 'delivery', 'sales_quote', 'marketplace', 'investor', 'procurement'].map(
            (k) => (
              <option key={k} value={k}>
                {k}
              </option>
            )
          )}
        </select>
        <textarea
          className="w-full rounded border px-2 py-1.5 text-sm bg-background"
          rows={2}
          placeholder="Summary (optional)"
          value={form.summary}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
        />
        <ConsoleBtn type="submit" variant="primary" disabled={Boolean(busy)}>
          {busy === 'create' ? '…' : 'Create'}
        </ConsoleBtn>
      </form>

      {!rooms.length && !msg ? (
        <ConsoleEmpty title="No deal rooms yet" hint="Customer-created rooms appear here after the first portal create." />
      ) : (
      <ul className="space-y-2 text-sm">
        {rooms.map((r) => (
          <li key={String(r.id)} className="rounded border border-border px-3 py-2 space-y-1">
            <p className="font-mono text-xs">
              {String(r.title)} · {String(r.kind)} · {String(r.status)}
              {r.oss_provider ? ` · oss=${String(r.oss_provider)}` : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              {['negotiating', 'accepted', 'closed', 'archived'].map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={Boolean(busy) || String(r.status) === s}
                  onClick={() => void setStatus(String(r.id), s)}
                  className="text-[10px] underline disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}
