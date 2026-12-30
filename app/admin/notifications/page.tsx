'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '../components/admin-fetch';
import type { AdminNotificationRow } from '../components/AdminNotificationBell';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

export default function AdminNotificationsPage() {
  const [rows, setRows] = useState<AdminNotificationRow[]>([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    const res = await adminFetch('list-admin-notifications');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Notifications could not be loaded');
      return;
    }
    setError('');
    setRows(((json as { notifications?: AdminNotificationRow[] }).notifications || []) as AdminNotificationRow[]);
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30_000);
    const onFocus = () => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const visible = rows.filter((row) => filter === 'all' || row.category === filter || (filter === 'unread' && !row.read));

  const deskNotifications = useAutoDesk(visible, 'notifications', { source: rows });
  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Notification center"
        description="Live staff events from billing, security, system, and operations tables. Each item opens the desk that can act on it."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Notifications' }]}
      />
      <div className="flex flex-wrap gap-2">
        {['all', 'unread', 'billing', 'security', 'system', 'ops'].map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded border px-2 py-1 text-[12px] ${filter === id ? 'border-signal text-signal' : 'border-border'}`}
          >
            {id}
          </button>
        ))}
        <button type="button" className="rounded border border-border px-2 py-1 text-[12px]" onClick={() => void adminFetch('mark-admin-notification', { all: true }).then(() => load())}>
          Mark all read
        </button>
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <AutoToolbar desk={deskNotifications} />
      <ul className="space-y-2">
        {deskNotifications.visible.map((row) => (
          <li key={row.id} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium">{row.title}</p>
                <p className="text-xs text-muted-foreground">{row.message}</p>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground mt-1">{row.category} · {row.severity}</p>
              </div>
              <div className="flex gap-2 text-[12px]">
                <Link href={row.href || '/admin/overview/'} className="underline">Open</Link>
                {!row.read ? (
                  <button type="button" className="underline" onClick={() => void adminFetch('mark-admin-notification', { id: row.id }).then(() => load())}>Mark read</button>
                ) : null}
                <button type="button" className="underline" onClick={() => void adminFetch('dismiss-admin-notification', { id: row.id }).then(() => load())}>Dismiss</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <DeskPager desk={deskNotifications} />
      {!error && visible.length === 0 ? <p className="text-sm text-muted-foreground">No notifications in this filter.</p> : null}
    </div>
  );
}
