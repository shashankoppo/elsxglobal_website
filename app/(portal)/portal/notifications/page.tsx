'use client';

import { useState, useEffect, useCallback } from 'react';
import { Bell, Check, Clock, Info, CheckCircle, AlertCircle, Settings } from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import { useDeskSync } from '@/hooks/use-desk-sync';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  severity: string;
  href?: string | null;
}

type Prefs = {
  email_enabled: boolean;
  sms_enabled: boolean;
  push_enabled: boolean;
  offers_enabled: boolean;
  renewal_reminders_enabled: boolean;
};

const DEFAULT_PREFS: Prefs = {
  email_enabled: true,
  sms_enabled: false,
  push_enabled: false,
  offers_enabled: true,
  renewal_reminders_enabled: true,
};

export default function NotificationsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchNotifications = useCallback(async () => {
    try {
      const [listRes, prefsRes] = await Promise.all([
        fetch('/api/portal/notifications', { cache: 'no-store' }),
        fetch('/api/portal/notification-preferences', { cache: 'no-store' }),
      ]);
      if (listRes.status === 401) {
        setNotifications([]);
        setLoading(false);
        return;
      }
      if (!listRes.ok) {
        setNotifications([]);
        setLoadError('Notifications could not be loaded.');
        return;
      }
      setLoadError('');
      const listJson = listRes.ok ? await listRes.json().catch(() => ({})) : {};
      const data = listJson?.data?.notifications || listJson?.notifications || [];
      setUserId(listRes.ok ? 'session' : null);
      if (Array.isArray(data) && data.length > 0) {
        setNotifications(
          data.map((item: Record<string, unknown>) => ({
            id: String(item.id),
            type: String(item.type || 'system'),
            title: String(item.title || 'Notification'),
            message: String(item.message || ''),
            time: item.created_at
              ? new Date(String(item.created_at)).toLocaleDateString()
              : 'Just now',
            read: Boolean(item.read),
            severity: String(item.severity || 'info'),
            href: item.href ? String(item.href) : null,
          }))
        );
      } else {
        setNotifications([]);
      }

      if (prefsRes.ok) {
        const json = await prefsRes.json();
        const p = json?.data || json;
        if (p && typeof p === 'object') {
          setPrefs({
            email_enabled: p.email_enabled !== false,
            sms_enabled: Boolean(p.sms_enabled),
            push_enabled: Boolean(p.push_enabled),
            offers_enabled: p.offers_enabled !== false,
            renewal_reminders_enabled: p.renewal_reminders_enabled !== false,
          });
        }
      }
    } catch (e) {
      console.warn('Real notifications fetch error:', e);
      setNotifications([]);
      setLoadError('Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: '/portal/notifications',
    onRemoteChange: () => void fetchNotifications(),
  });

  useEffect(() => {
    void fetchNotifications();
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchNotifications();
    }, 20_000);
    const onFocus = () => { void fetchNotifications(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchNotifications]);

  const savePrefs = async (next: Prefs) => {
    setPrefs(next);
    setPrefsSaving(true);
    try {
      await fetch('/api/portal/notification-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
    } catch (e) {
      console.error('Error saving notification preferences:', e);
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleMarkAllRead = async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (userId) {
      try {
        const res = await fetch('/api/portal/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        });
        if (!res.ok) setNotifications(previous);
      } catch {
        setNotifications(previous);
      }
    }
  };

  const handleMarkRead = async (id: string) => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (userId) {
      try {
        const res = await fetch('/api/portal/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        if (!res.ok) setNotifications(previous);
      } catch {
        setNotifications(previous);
      }
    }
  };

  const filteredNotifs = notifications.filter((n) => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Unread') return !n.read;
    return (n.type || '').toLowerCase() === activeFilter.toLowerCase();
  });

  const getBorderColor = (severity: string) => {
    switch (severity) {
      case 'warn': return 'border-l-4 border-l-amber-500';
      case 'info': return 'border-l-4 border-l-cyan-500';
      case 'success': return 'border-l-4 border-l-green-500';
      default: return 'border-l-4 border-l-signal';
    }
  };

  const getIcon = (severity: string) => {
    switch (severity) {
      case 'warn': return <AlertCircle className="h-5 w-5 text-amber-500" />;
      case 'info': return <Info className="h-5 w-5 text-cyan-500" />;
      case 'success': return <CheckCircle className="h-5 w-5 text-green-500" />;
      default: return <Bell className="h-5 w-5 text-signal" />;
    }
  };

  return (
    <div className="v4-page">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-signal font-mono">Portal</span>
            <span className="text-text-muted-v4 text-xs">/</span>
            <span className="text-xs text-text-primary-v4 font-medium">Notifications</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary-v4 mt-1 flex items-center gap-2.5">
            <Bell className="h-6 w-6 text-signal" /> Notifications Center
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5">
            Billing, renewal reminders, offers, and support updates.
            {live ? ' Live sync connected.' : ' Live sync reconnecting.'}
          </p>
        </div>

        <button
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-btn v4-btn-secondary text-xs font-semibold hover:border-signal transition-colors"
        >
          <Check className="h-3.5 w-3.5" /> Mark all as read
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-2 terminal-scrollbar">
            {['All', 'Unread', 'Billing', 'Renewal', 'Offer', 'Support', 'Security', 'System'].map(
              (filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap border ${
                    activeFilter === filter
                      ? 'bg-signal/10 text-signal border-signal/30'
                      : 'bg-ink-surface text-text-secondary-v4 border-hairline hover:bg-ink-surface-2'
                  }`}
                >
                  {filter}
                </button>
              )
            )}
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="p-12 rounded-2xl bg-ink-surface border border-hairline text-center text-xs text-text-secondary-v4">
                Loading…
              </div>
            ) : loadError ? (
              <div className="p-12 rounded-2xl bg-ink-surface border border-hairline text-center">
                <h3 className="text-sm font-bold text-text-primary-v4 mb-1">Notifications could not be loaded</h3>
                <p className="text-xs text-text-secondary-v4">{loadError}</p>
              </div>
            ) : filteredNotifs.length === 0 ? (
              <div className="p-12 rounded-2xl bg-ink-surface border border-hairline text-center">
                <Bell className="h-12 w-12 text-text-muted-v4 mx-auto mb-4 opacity-50" />
                <h3 className="text-sm font-bold text-text-primary-v4 mb-1">No notifications</h3>
                <p className="text-xs text-text-secondary-v4">
                  Empty stays empty until a billing, renewal, support, or security event is stored for this account.
                </p>
              </div>
            ) : (
              filteredNotifs.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (!notif.read) void handleMarkRead(notif.id);
                    if (notif.href) window.location.href = notif.href;
                  }}
                  className={`p-4 rounded-xl bg-ink-surface border-y border-r border-hairline transition-colors cursor-pointer ${getBorderColor(
                    notif.severity
                  )} ${
                    !notif.read
                      ? 'bg-ink-surface-2 hover:bg-ink-surface/80'
                      : 'hover:bg-ink-surface-2/50 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="mt-0.5">{getIcon(notif.severity)}</div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <h4
                          className={`text-sm font-semibold ${
                            !notif.read ? 'text-text-primary-v4' : 'text-text-secondary-v4'
                          }`}
                        >
                          {notif.title}
                        </h4>
                        <div className="flex items-center gap-2">
                          {!notif.read && <span className="h-2 w-2 rounded-full bg-signal"></span>}
                          <span className="text-[11px] text-text-muted-v4 flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3" /> {notif.time}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-text-secondary-v4 leading-relaxed">{notif.message}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <PanelCard className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings className="h-4 w-4 text-signal" />
              <h3 className="text-sm font-bold text-text-primary-v4">Preferences</h3>
              {prefsSaving ? (
                <span className="text-[10px] text-text-muted-v4 ml-auto">Saving…</span>
              ) : null}
            </div>

            <div className="space-y-4">
              {(
                [
                  ['email_enabled', 'Email notifications'],
                  ['renewal_reminders_enabled', 'Renewal reminders'],
                  ['offers_enabled', 'Offers & notices'],
                  ['sms_enabled', 'SMS alerts (Twilio when configured)'],
                  ['push_enabled', 'Browser push (VAPID when configured)'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between cursor-pointer group">
                  <span className="text-xs text-text-secondary-v4 group-hover:text-text-primary-v4 transition-colors">
                    {label}
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={async (e) => {
                      const next = { ...prefs, [key]: e.target.checked };
                      await savePrefs(next);
                      if (key === 'push_enabled' && e.target.checked) {
                        try {
                          const cfg = await fetch('/api/portal/push').then((r) => r.json());
                          const publicKey = cfg?.data?.publicKey || cfg?.publicKey;
                          if (!publicKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
                            return;
                          }
                          const reg = await navigator.serviceWorker.register('/sw-push.js').catch(() => null);
                          if (!reg) return;
                          const permission = await Notification.requestPermission();
                          if (permission !== 'granted') return;
                          const urlBase64ToUint8Array = (base64String: string) => {
                            const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
                            const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
                            const raw = window.atob(base64);
                            const out = new Uint8Array(raw.length);
                            for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
                            return out;
                          };
                          const sub = await reg.pushManager.subscribe({
                            userVisibleOnly: true,
                            applicationServerKey: urlBase64ToUint8Array(String(publicKey)),
                          });
                          const json = sub.toJSON();
                          await fetch('/api/portal/push', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(json),
                          });
                        } catch (err) {
                          console.warn('Push subscribe failed', err);
                        }
                      }
                    }}
                    className="accent-signal"
                  />
                </label>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-hairline">
              <p className="text-[10px] text-text-muted-v4 leading-relaxed">
                Critical security alerts are always emailed. SMS needs Twilio env; browser push needs
                VAPID keys on the app plus a service worker.
              </p>
            </div>
          </PanelCard>
        </div>
      </div>
    </div>
  );
}
