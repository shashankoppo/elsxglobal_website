'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { adminFetch } from './admin-fetch';

export type AdminNotificationRow = {
  id: string;
  title: string;
  message: string;
  href?: string | null;
  severity?: string;
  read?: boolean;
  category?: string;
  created_at?: string;
};

export function AdminNotificationBell({
  onCritical,
}: {
  onCritical?: (title: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<AdminNotificationRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');

  const criticalRef = useRef(onCritical);
  criticalRef.current = onCritical;

  const load = useCallback(async () => {
    const res = await adminFetch('list-admin-notifications').catch(() => null);
    if (!res) {
      setError('Notifications could not be loaded');
      return;
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Notifications could not be loaded');
      return;
    }
    setError('');
    const next = ((json as { notifications?: AdminNotificationRow[] }).notifications || []) as AdminNotificationRow[];
    setRows(next);
    setUnread(Number((json as { unreadCount?: number }).unreadCount || 0));
    const critical = next.find((row) => !row.read && row.severity === 'critical');
    if (critical && criticalRef.current) {
      const seenKey = `admin-note-${critical.id}`;
      if (typeof window !== 'undefined' && !sessionStorage.getItem(seenKey)) {
        sessionStorage.setItem(seenKey, '1');
        criticalRef.current(critical.title);
      }
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function mark(id?: string, all = false) {
    const res = await adminFetch('mark-admin-notification', all ? { all: true } : { id });
    if (res.ok) void load();
  }

  async function dismiss(id: string) {
    const res = await adminFetch('dismiss-admin-notification', { id });
    if (res.ok) void load();
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="relative p-1.5 rounded-md text-muted-foreground hover:bg-muted transition-colors"
        aria-label={unread > 0 ? `${unread} unread admin notifications` : 'Admin notifications'}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-signal" /> : null}
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-lg border border-border bg-background shadow-xl z-50 p-2">
            <div className="flex items-center justify-between px-2 py-1">
              <p className="text-xs font-semibold">Notifications</p>
              <div className="flex gap-2">
                <button type="button" className="text-[11px] underline" onClick={() => void mark(undefined, true)}>Mark all read</button>
                <Link href="/admin/notifications/" className="text-[11px] underline" onClick={() => setOpen(false)}>Open desk</Link>
              </div>
            </div>
            {error ? <p className="px-2 py-2 text-[12px] text-red-400">{error}</p> : null}
            {!error && rows.length === 0 ? <p className="px-2 py-4 text-[12px] text-muted-foreground">No live events right now.</p> : null}
            {rows.map((row) => (
              <div key={row.id} className={`rounded-md px-2 py-2 ${row.read ? 'opacity-70' : 'bg-muted/30'}`}>
                <Link href={row.href || '/admin/notifications/'} className="block" onClick={() => { void mark(row.id); setOpen(false); }}>
                  <p className="text-[12px] font-medium">{row.title}</p>
                  <p className="text-[11px] text-muted-foreground">{row.message}</p>
                </Link>
                <div className="mt-1 flex gap-2">
                  {!row.read ? <button type="button" className="text-[10px] underline" onClick={() => void mark(row.id)}>Mark read</button> : null}
                  <button type="button" className="text-[10px] underline" onClick={() => void dismiss(row.id)}>Dismiss</button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
