'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

export default function AdminDealRoomsPage() {
  const [rooms, setRooms] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    void (async () => {
      const res = await adminFetch('list-deal-rooms', { limit: 100 });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg((json as { error?: string }).error || 'Load failed — redeploy for migrations');
        return;
      }
      setRooms((json as { rooms?: Array<Record<string, unknown>> }).rooms || []);
    })();
  }, []);

  return (
    <div className="p-6 max-w-4xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Deal rooms</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Universal rooms across partner, reseller, quote, marketplace, and investor contexts.
          ConeShare bindings show as oss_provider on the room.
        </p>
      </div>
      {msg && <p className="text-sm text-red-500">{msg}</p>}
      <ul className="space-y-2 text-sm">
        {rooms.map((r) => (
          <li key={String(r.id)} className="rounded border border-border px-3 py-2 font-mono text-xs">
            {String(r.title)} · {String(r.kind)} · {String(r.status)}
            {r.oss_provider ? ` · oss=${String(r.oss_provider)}` : ''}
          </li>
        ))}
        {!rooms.length && !msg && (
          <li className="text-muted-foreground">No rooms yet.</li>
        )}
      </ul>
    </div>
  );
}
