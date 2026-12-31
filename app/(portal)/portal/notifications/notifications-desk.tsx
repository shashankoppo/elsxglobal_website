'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, Check, Clock, Info, CheckCircle, AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { PanelCard } from '@/components/ui/panel-card';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { EcosystemMonitorBanner } from '@/components/portal/EcosystemMonitorBanner';
import { CONTACT } from '@/lib/contact';

const DESK_WORKFLOW_ID = 'alerts';

type Leaf = 'inbox' | 'alerts' | 'preferences' | 'channels';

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
  phone_e164: string;
};

const DEFAULT_PREFS: Prefs = {
  email_enabled: true,
  sms_enabled: false,
  push_enabled: false,
  offers_enabled: true,
  renewal_reminders_enabled: true,
  phone_e164: '',
};

type Channels = {
  mailReady: boolean;
  pushConfigured: boolean;
  smsConfigured: boolean;
};

type AlertRule = {
  id: string;
  name: string;
  enabled: boolean;
  condition_kind: 'metric' | 'notification';
  metric_product: string | null;
  metric_field: string | null;
  metric_window_days: number;
  notification_type: string | null;
  notification_severity: string | null;
  notification_unread_only: boolean;
  comparator: string;
  threshold: number;
  channel: 'in_app' | 'email';
  last_fired_at: string | null;
};

type RuleDraft = {
  name: string;
  condition_kind: 'metric' | 'notification';
  metric_product: string;
  metric_field: 'amount_paise' | 'quantity';
  metric_window_days: string;
  notification_type: string;
  notification_severity: string;
  notification_unread_only: boolean;
  comparator: string;
  threshold: string;
  channel: 'in_app' | 'email';
};

const DEFAULT_RULE_DRAFT: RuleDraft = {
  name: '',
  condition_kind: 'metric',
  metric_product: '',
  metric_field: 'amount_paise',
  metric_window_days: '30',
  notification_type: '',
  notification_severity: '',
  notification_unread_only: false,
  comparator: 'gte',
  threshold: '0',
  channel: 'in_app',
};

const LEAVES: Array<{ id: Leaf; label: string; href: string }> = [
  { id: 'inbox', label: 'Inbox', href: '/portal/notifications' },
  { id: 'alerts', label: 'Alert rules', href: '/portal/notifications/alerts' },
  { id: 'preferences', label: 'Preferences', href: '/portal/notifications/preferences' },
  { id: 'channels', label: 'Channels', href: '/portal/notifications/channels' },
];

const KNOWN_LEAVES = [
  'inbox',
  'unread',
  'alerts',
  'rules',
  'query',
  'configure',
  'create',
  'preferences',
  'settings',
  'channels',
  'push',
  'sms',
];

function leafFromPath(pathname: string, explicit?: string): Leaf {
  const raw = (explicit || pathname.replace(/^\/portal\/notifications\/?/, '') || 'inbox').split('/')[0];
  if (raw === 'alerts' || raw === 'rules' || raw === 'query' || raw === 'configure' || raw === 'create') return 'alerts';
  if (raw === 'preferences' || raw === 'settings') return 'preferences';
  if (raw === 'channels' || raw === 'push' || raw === 'sms') return 'channels';
  return 'inbox';
}

async function fetchDesk(path: string, init?: RequestInit) {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 30_000);
  try {
    return await fetch(path, { ...init, cache: 'no-store', signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function formatLastFire(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
}

function ruleConditionLabel(rule: AlertRule): string {
  if (rule.condition_kind === 'metric') {
    const product = rule.metric_product || 'all products';
    const field = rule.metric_field === 'quantity' ? 'quantity' : 'amount_paise';
    return `usage ${product} ${field} ${rule.comparator} ${rule.threshold} / ${rule.metric_window_days}d`;
  }
  const type = rule.notification_type || 'any type';
  const severity = rule.notification_severity || 'any severity';
  const unread = rule.notification_unread_only ? ' unread' : '';
  return `notifications ${type} ${severity}${unread} ${rule.comparator} ${rule.threshold}`;
}

function apiMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

async function subscribeBrowserPush() {
  const cfg = await fetch('/api/portal/push').then((r) => r.json());
  const publicKey = cfg?.data?.publicKey || cfg?.publicKey;
  if (!publicKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { ok: false, reason: 'Browser push stays unavailable until VAPID keys and a service worker are present.' };
  }
  const reg = await navigator.serviceWorker.register('/sw-push.js').catch(() => null);
  if (!reg) return { ok: false, reason: 'Service worker could not be registered.' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'Browser permission was not granted.' };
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
  const res = await fetch('/api/portal/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(json),
  });
  if (!res.ok) return { ok: false, reason: 'Push subscription could not be saved.' };
  return { ok: true, reason: 'Browser push subscription saved.' };
}

export function NotificationsDesk({ initialLeaf }: { initialLeaf?: string }) {
  const pathname = usePathname() || '/portal/notifications';
  const leaf = leafFromPath(pathname, initialLeaf);
  const unknownLeaf = Boolean(initialLeaf && !KNOWN_LEAVES.includes(initialLeaf));

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeFilter, setActiveFilter] = useState(initialLeaf === 'unread' ? 'Unread' : 'All');
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [channels, setChannels] = useState<Channels>({ mailReady: false, pushConfigured: false, smsConfigured: false });
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState('');
  const [prefsError, setPrefsError] = useState('');
  const [loading, setLoading] = useState(true);
  const prefsSavingRef = useRef(false);
  const loadSeq = useRef(0);
  const [loadError, setLoadError] = useState('');
  const [signedIn, setSignedIn] = useState(true);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [rulesError, setRulesError] = useState('');
  const [rulesLoading, setRulesLoading] = useState(true);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleNotice, setRuleNotice] = useState('');
  const [channelNotice, setChannelNotice] = useState('');

  const applyPrefsPayload = (payload: Record<string, unknown>, pushPayload?: Record<string, unknown>) => {
    setPrefs({
      email_enabled: payload.email_enabled !== false,
      sms_enabled: Boolean(payload.sms_enabled),
      push_enabled: Boolean(payload.push_enabled),
      offers_enabled: payload.offers_enabled !== false,
      renewal_reminders_enabled: payload.renewal_reminders_enabled !== false,
      phone_e164: payload.phone_e164 ? String(payload.phone_e164) : '',
    });
    const ch = (payload.channels || {}) as Record<string, unknown>;
    setChannels({
      mailReady: Boolean(ch.mailReady),
      pushConfigured: Boolean(ch.pushConfigured || pushPayload?.configured),
      smsConfigured: Boolean(ch.smsConfigured || pushPayload?.smsConfigured),
    });
    setPrefsLoaded(true);
  };

  const fetchNotifications = useCallback(async () => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    try {
      const [listRes, prefsRes, pushRes, alertsRes] = await Promise.all([
        fetchDesk('/api/portal/notifications'),
        fetchDesk('/api/portal/notification-preferences'),
        fetchDesk('/api/portal/push'),
        fetchDesk('/api/portal/alerts'),
      ]);
      if (seq !== loadSeq.current) return;

      const pushJson = pushRes.ok ? await pushRes.json().catch(() => ({})) : {};
      const pushPayload = pushJson?.data || pushJson;

      if (alertsRes.status === 401) {
        setRules([]);
        setRulesError('');
        setRulesLoading(false);
      } else if (!alertsRes.ok) {
        const alertsJson = await alertsRes.json().catch(() => ({}));
        setRules([]);
        setRulesError(apiMessage(alertsJson, 'Alert rules could not be loaded.'));
        setRulesLoading(false);
      } else {
        const alertsJson = await alertsRes.json().catch(() => ({}));
        const payload = alertsJson?.data || alertsJson;
        const rows = Array.isArray(payload?.rules) ? payload.rules : [];
        setRules(
          rows.map((item: Record<string, unknown>) => ({
            id: String(item.id),
            name: String(item.name || 'Alert rule'),
            enabled: Boolean(item.enabled),
            condition_kind: item.condition_kind === 'notification' ? 'notification' : 'metric',
            metric_product: item.metric_product ? String(item.metric_product) : null,
            metric_field: item.metric_field ? String(item.metric_field) : null,
            metric_window_days: Number(item.metric_window_days) || 30,
            notification_type: item.notification_type ? String(item.notification_type) : null,
            notification_severity: item.notification_severity ? String(item.notification_severity) : null,
            notification_unread_only: Boolean(item.notification_unread_only),
            comparator: String(item.comparator || 'gte'),
            threshold: Number(item.threshold || 0),
            channel: item.channel === 'email' ? 'email' : 'in_app',
            last_fired_at: item.last_fired_at ? String(item.last_fired_at) : null,
          }))
        );
        setChannels((prev) => ({ ...prev, mailReady: Boolean(payload?.mailReady) }));
        setRulesError('');
        setRulesLoading(false);
      }

      if (listRes.status === 401 || prefsRes.status === 401) {
        setSignedIn(false);
        setNotifications([]);
        setLoadError('Sign in required to load notifications.');
        setPrefsLoaded(true);
        setLoading(false);
        return;
      }
      setSignedIn(true);
      if (!listRes.ok) {
        setNotifications([]);
        setLoadError('Notifications could not be loaded.');
        return;
      }
      setLoadError('');
      const listJson = await listRes.json().catch(() => ({}));
      const data = listJson?.data?.notifications || listJson?.notifications || [];
      if (Array.isArray(data) && data.length > 0) {
        setNotifications(
          data.map((item: Record<string, unknown>) => ({
            id: String(item.id),
            type: String(item.type || 'system'),
            title: String(item.title || 'Notification'),
            message: String(item.message || ''),
            time: item.created_at ? new Date(String(item.created_at)).toLocaleString() : 'Date not stored',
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
        if (p && typeof p === 'object' && !prefsSavingRef.current) {
          applyPrefsPayload(p as Record<string, unknown>, pushPayload);
        }
      } else {
        setChannels((prev) => ({
          ...prev,
          pushConfigured: Boolean(pushPayload?.configured),
          smsConfigured: Boolean(pushPayload?.smsConfigured),
        }));
        setPrefsError('Preferences could not be loaded.');
        setPrefsLoaded(true);
      }
    } catch {
      if (seq !== loadSeq.current) return;
      setNotifications([]);
      setLoadError('Notifications could not be loaded.');
      setRules([]);
      setRulesError('Alert rules could not be loaded.');
      setRulesLoading(false);
      setPrefsLoaded(true);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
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
    const onFocus = () => {
      void fetchNotifications();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchNotifications]);

  const savePrefs = async (next: Prefs) => {
    const previous = prefs;
    setPrefs(next);
    prefsSavingRef.current = true;
    setPrefsSaving(true);
    setPrefsError('');
    setPrefsNotice('');
    try {
      const res = await fetchDesk('/api/portal/notification-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email_enabled: next.email_enabled,
          sms_enabled: next.sms_enabled,
          push_enabled: next.push_enabled,
          offers_enabled: next.offers_enabled,
          renewal_reminders_enabled: next.renewal_reminders_enabled,
          phone_e164: next.phone_e164.trim() ? next.phone_e164.trim() : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPrefs(previous);
        setPrefsError(apiMessage(json, 'Preferences could not be saved.'));
        return;
      }
      const p = json?.data || json;
      if (p && typeof p === 'object') {
        applyPrefsPayload(p as Record<string, unknown>);
      }
      setPrefsNotice('Preferences saved.');
    } catch {
      setPrefs(previous);
      setPrefsError('Preferences could not be saved.');
    } finally {
      prefsSavingRef.current = false;
      setPrefsSaving(false);
    }
  };

  const handleMarkAllRead = async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      const res = await fetchDesk('/api/portal/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) setNotifications(previous);
    } catch {
      setNotifications(previous);
    }
  };

  const handleMarkRead = async (id: string, read: boolean) => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
    try {
      const res = await fetchDesk('/api/portal/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, read }),
      });
      if (!res.ok) setNotifications(previous);
    } catch {
      setNotifications(previous);
    }
  };

  const filteredNotifs = notifications.filter((n) => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Unread') return !n.read;
    return (n.type || '').toLowerCase() === activeFilter.toLowerCase();
  });

  const getBorderColor = (severity: string) => {
    switch (severity) {
      case 'warn':
        return 'border-l-4 border-l-amber-500';
      case 'info':
        return 'border-l-4 border-l-cyan-500';
      case 'success':
        return 'border-l-4 border-l-green-500';
      default:
        return 'border-l-4 border-l-signal';
    }
  };

  const getIcon = (severity: string) => {
    switch (severity) {
      case 'warn':
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      case 'info':
        return <Info className="h-5 w-5 text-cyan-500" />;
      case 'success':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      default:
        return <Bell className="h-5 w-5 text-signal" />;
    }
  };

  return (
    <div className="v4-page space-y-4">
      <ConsolePageHeader
        title="Alerts and notifications"
        description={`Inbox rows, stored-data rules, and delivery preferences for this account.${live ? ' Live sync connected.' : ' Live sync reconnecting.'}`}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Notifications' },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => void fetchNotifications()} disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </ConsoleBtn>
            {leaf === 'inbox' ? (
              <ConsoleBtn onClick={() => void handleMarkAllRead()} disabled={loading || notifications.every((row) => row.read)}>
                <Check className="h-3.5 w-3.5" /> Mark all as read
              </ConsoleBtn>
            ) : null}
          </div>
        }
      />

      <EcosystemMonitorBanner />

      <ProviderStatusBanner
        connected={!loadError && signedIn}
        provider="Account notifications"
        detail="This inbox lists stored notifications for the signed-in account."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <ProviderStatusBanner
        connected={!rulesError}
        provider="Alarm rules"
        detail="Rules compare stored usage_records or notifications. Last fire stays empty until a rule evaluates true. This desk is not CloudWatch."
      />
      <ProviderStatusBanner
        connected={channels.pushConfigured}
        provider="Browser push"
        detail="Push delivery needs VAPID keys and a service worker. Inbox rows still load when push is off."
      />
      <ProviderStatusBanner
        connected={channels.smsConfigured}
        provider="SMS"
        detail="SMS stays unavailable until Twilio is configured. Preference flags do not invent delivery."
      />
      <ProviderStatusBanner
        connected={channels.mailReady}
        provider="Email channel"
        detail="Email delivery uses the existing mail path when a transport is configured. In-app delivery still writes an inbox row."
      />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter
          label="Inbox"
          value={loading || loadError ? null : notifications.length}
          unavailable={loading ? 'Loading stored notifications' : 'Unavailable'}
        />
        <HonestMeter
          label="Unread"
          value={loading || loadError ? null : notifications.filter((row) => !row.read).length}
          unavailable={loading ? 'Loading stored notifications' : 'Unavailable'}
        />
        <HonestMeter
          label="Rules"
          value={rulesLoading || rulesError ? null : rules.length}
          unavailable={rulesLoading ? 'Loading stored rules' : 'Unavailable'}
        />
        <HonestMeter
          label="Last fire"
          value={
            rulesLoading || rulesError
              ? null
              : rules.some((row) => row.last_fired_at)
                ? formatLastFire(rules.find((row) => row.last_fired_at)?.last_fired_at || null)
                : null
          }
          unavailable={rulesLoading ? 'Loading stored rules' : 'Empty until a rule evaluates true'}
        />
      </div>

      <ConsoleTabs
        items={LEAVES.map((item) => ({
          href: item.href,
          label: item.label,
          active: leaf === item.id,
        }))}
      />

      {unknownLeaf ? <ConsoleEmpty title="Unknown notifications leaf" hint="Open Inbox, Alert rules, Preferences, or Channels." /> : null}

      {loadError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          <p>{loadError}</p>
          {!signedIn ? (
            <Link href="/portal/login?redirect=/portal/notifications" className="mt-2 inline-block text-signal underline">
              Sign in
            </Link>
          ) : (
            <ConsoleBtn className="mt-2" onClick={() => void fetchNotifications()}>
              Retry
            </ConsoleBtn>
          )}
        </div>
      ) : null}

      {leaf === 'alerts' && !unknownLeaf ? (
        <PanelCard className="p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-text-primary-v4">Alarm rules</h2>
            <p className="text-xs text-text-secondary-v4 mt-1">
              Create a metric rule against stored usage, or a notification rule against inbox rows. Disable a rule to stop evaluation.
            </p>
          </div>
          <form
            className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              void (async () => {
                setRuleSaving(true);
                setRuleNotice('');
                try {
                  const body: Record<string, unknown> = {
                    name: ruleDraft.name,
                    condition_kind: ruleDraft.condition_kind,
                    comparator: ruleDraft.comparator,
                    threshold: Number(ruleDraft.threshold),
                    channel: ruleDraft.channel,
                  };
                  if (ruleDraft.condition_kind === 'metric') {
                    body.metric_product = ruleDraft.metric_product || null;
                    body.metric_field = ruleDraft.metric_field;
                    body.metric_window_days = Number(ruleDraft.metric_window_days);
                  } else {
                    body.notification_type = ruleDraft.notification_type || null;
                    body.notification_severity = ruleDraft.notification_severity || null;
                    body.notification_unread_only = ruleDraft.notification_unread_only;
                  }
                  const res = await fetchDesk('/api/portal/alerts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                  });
                  const json = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    setRuleNotice(apiMessage(json, 'Alert rule could not be saved.'));
                    return;
                  }
                  setRuleDraft(DEFAULT_RULE_DRAFT);
                  setRuleNotice('Rule saved. Last fire updates only after stored data matches.');
                  await fetchNotifications();
                } catch {
                  setRuleNotice('Alert rule could not be saved.');
                } finally {
                  setRuleSaving(false);
                }
              })();
            }}
          >
            <label className="text-xs text-text-secondary-v4">
              Name
              <input
                className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                value={ruleDraft.name}
                onChange={(event) => setRuleDraft((prev) => ({ ...prev, name: event.target.value }))}
                required
              />
            </label>
            <label className="text-xs text-text-secondary-v4">
              Condition
              <select
                className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                value={ruleDraft.condition_kind}
                onChange={(event) =>
                  setRuleDraft((prev) => ({
                    ...prev,
                    condition_kind: event.target.value === 'notification' ? 'notification' : 'metric',
                  }))
                }
              >
                <option value="metric">Stored usage metric</option>
                <option value="notification">Stored notification</option>
              </select>
            </label>
            <label className="text-xs text-text-secondary-v4">
              Channel
              <select
                className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                value={ruleDraft.channel}
                onChange={(event) =>
                  setRuleDraft((prev) => ({
                    ...prev,
                    channel: event.target.value === 'email' ? 'email' : 'in_app',
                  }))
                }
              >
                <option value="in_app">In-app inbox</option>
                <option value="email">Email{channels.mailReady ? '' : ' (mail path when configured)'}</option>
              </select>
            </label>
            {ruleDraft.condition_kind === 'metric' ? (
              <>
                <label className="text-xs text-text-secondary-v4">
                  Product
                  <input
                    className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                    placeholder="all products"
                    value={ruleDraft.metric_product}
                    onChange={(event) => setRuleDraft((prev) => ({ ...prev, metric_product: event.target.value }))}
                  />
                </label>
                <label className="text-xs text-text-secondary-v4">
                  Metric
                  <select
                    className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                    value={ruleDraft.metric_field}
                    onChange={(event) =>
                      setRuleDraft((prev) => ({
                        ...prev,
                        metric_field: event.target.value === 'quantity' ? 'quantity' : 'amount_paise',
                      }))
                    }
                  >
                    <option value="amount_paise">amount_paise</option>
                    <option value="quantity">quantity</option>
                  </select>
                </label>
                <label className="text-xs text-text-secondary-v4">
                  Window days
                  <input
                    className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                    type="number"
                    min={1}
                    max={90}
                    value={ruleDraft.metric_window_days}
                    onChange={(event) => setRuleDraft((prev) => ({ ...prev, metric_window_days: event.target.value }))}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="text-xs text-text-secondary-v4">
                  Notification type
                  <select
                    className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                    value={ruleDraft.notification_type}
                    onChange={(event) => setRuleDraft((prev) => ({ ...prev, notification_type: event.target.value }))}
                  >
                    <option value="">Any type</option>
                    {['system', 'billing', 'security', 'support', 'offer', 'renewal'].map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-text-secondary-v4">
                  Severity
                  <select
                    className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                    value={ruleDraft.notification_severity}
                    onChange={(event) => setRuleDraft((prev) => ({ ...prev, notification_severity: event.target.value }))}
                  >
                    <option value="">Any severity</option>
                    {['info', 'success', 'warn', 'error'].map((severity) => (
                      <option key={severity} value={severity}>
                        {severity}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-xs text-text-secondary-v4 mt-6">
                  <input
                    type="checkbox"
                    className="accent-signal"
                    checked={ruleDraft.notification_unread_only}
                    onChange={(event) =>
                      setRuleDraft((prev) => ({ ...prev, notification_unread_only: event.target.checked }))
                    }
                  />
                  Unread only
                </label>
              </>
            )}
            <label className="text-xs text-text-secondary-v4">
              Comparator
              <select
                className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                value={ruleDraft.comparator}
                onChange={(event) => setRuleDraft((prev) => ({ ...prev, comparator: event.target.value }))}
              >
                {['gte', 'gt', 'lte', 'lt', 'eq'].map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-text-secondary-v4">
              Threshold
              <input
                className="mt-1 w-full rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-primary-v4"
                type="number"
                value={ruleDraft.threshold}
                onChange={(event) => setRuleDraft((prev) => ({ ...prev, threshold: event.target.value }))}
                required
              />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={ruleSaving || !ruleDraft.name.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-btn v4-btn-secondary text-xs font-semibold hover:border-signal transition-colors disabled:opacity-50"
              >
                {ruleSaving ? 'Saving…' : 'Create rule'}
              </button>
            </div>
          </form>
          {ruleNotice ? <p className="text-xs text-text-secondary-v4">{ruleNotice}</p> : null}
          {rulesLoading ? (
            <p className="text-xs text-text-secondary-v4 inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading rules…
            </p>
          ) : rulesError ? (
            <div className="text-xs text-text-secondary-v4">
              <p>{rulesError}</p>
              <ConsoleBtn className="mt-2" onClick={() => void fetchNotifications()}>
                Retry
              </ConsoleBtn>
            </div>
          ) : rules.length === 0 ? (
            <ConsoleEmpty title="No alarm rules yet" hint="Empty stays empty until you create one." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted-v4">
                    <th className="py-2 pr-3">Rule</th>
                    <th className="py-2 pr-3">Condition</th>
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 pr-3">Last fire</th>
                    <th className="py-2 pr-3">State</th>
                    <th className="py-2"> </th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.id} className="border-t border-hairline">
                      <td className="py-2 pr-3 text-text-primary-v4">{rule.name}</td>
                      <td className="py-2 pr-3 text-text-secondary-v4">{ruleConditionLabel(rule)}</td>
                      <td className="py-2 pr-3">{rule.channel === 'email' ? 'email' : 'in-app'}</td>
                      <td className="py-2 pr-3 font-mono">{formatLastFire(rule.last_fired_at)}</td>
                      <td className="py-2 pr-3">{rule.enabled ? 'enabled' : 'disabled'}</td>
                      <td className="py-2 space-x-2">
                        <button
                          type="button"
                          className="text-signal"
                          onClick={() => {
                            void (async () => {
                              const res = await fetchDesk('/api/portal/alerts', {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
                              });
                              if (!res.ok) {
                                setRuleNotice('Alert rule could not be updated.');
                                return;
                              }
                              await fetchNotifications();
                            })();
                          }}
                        >
                          {rule.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="text-bad"
                          onClick={() => {
                            void (async () => {
                              const res = await fetchDesk(`/api/portal/alerts?id=${encodeURIComponent(rule.id)}`, {
                                method: 'DELETE',
                              });
                              if (!res.ok) {
                                setRuleNotice('Alert rule could not be deleted.');
                                return;
                              }
                              await fetchNotifications();
                            })();
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelCard>
      ) : null}

      {leaf === 'inbox' && !unknownLeaf ? (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-2 terminal-scrollbar">
            {['All', 'Unread', 'Billing', 'Renewal', 'Offer', 'Support', 'Security', 'System'].map((filter) => (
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
            ))}
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="p-12 rounded-2xl bg-ink-surface border border-hairline text-center text-xs text-text-secondary-v4 inline-flex w-full items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading stored notifications…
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
                  className={`p-4 rounded-xl bg-ink-surface border-y border-r border-hairline transition-colors ${getBorderColor(
                    notif.severity
                  )} ${!notif.read ? 'bg-ink-surface-2 hover:bg-ink-surface/80' : 'hover:bg-ink-surface-2/50 opacity-80'}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="mt-0.5">{getIcon(notif.severity)}</div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <h4 className={`text-sm font-semibold ${!notif.read ? 'text-text-primary-v4' : 'text-text-secondary-v4'}`}>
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
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                        {notif.href ? (
                          <a href={notif.href} className="text-signal underline">
                            Open
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className="text-signal"
                          onClick={() => void handleMarkRead(notif.id, !notif.read)}
                        >
                          {notif.read ? 'Mark unread' : 'Mark read'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {leaf === 'preferences' && !unknownLeaf ? (
        <PanelCard className="p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-text-primary-v4">Preferences</h2>
            <p className="text-xs text-text-secondary-v4 mt-1">
              Choose which stored events this account wants. Unconfigured push and SMS stay unavailable. Saving a flag does not invent a delivery path.
            </p>
          </div>
          {!prefsLoaded ? (
            <p className="inline-flex items-center gap-2 text-xs text-text-secondary-v4">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading stored preferences…
            </p>
          ) : null}
          {prefsSaving ? <p className="text-[10px] text-text-muted-v4">Saving…</p> : null}
          {prefsNotice ? <p className="text-xs text-text-secondary-v4">{prefsNotice}</p> : null}
          {prefsError ? (
            <div className="text-xs text-bad">
              <p>{prefsError}</p>
              <ConsoleBtn className="mt-2" onClick={() => void fetchNotifications()}>
                Retry
              </ConsoleBtn>
            </div>
          ) : null}

          {prefsLoaded ? (
            <>
              <div className="space-y-4">
                {(
                  [
                    ['email_enabled', 'Email notifications', true],
                    ['renewal_reminders_enabled', 'Renewal reminders', true],
                    ['offers_enabled', 'Offers & notices', true],
                    ['sms_enabled', 'SMS alerts', channels.smsConfigured],
                    ['push_enabled', 'Browser push', channels.pushConfigured],
                  ] as const
                ).map(([key, label, available]) => (
                  <label key={key} className={`flex items-center justify-between ${available ? 'cursor-pointer' : 'opacity-70'}`}>
                    <span className="text-xs text-text-secondary-v4">
                      {label}
                      {!available ? ' · unavailable' : ''}
                    </span>
                    <input
                      type="checkbox"
                      checked={available ? prefs[key] : false}
                      disabled={!available || prefsSaving}
                      onChange={async (e) => {
                        const next = { ...prefs, [key]: e.target.checked };
                        await savePrefs(next);
                      }}
                      className="accent-signal"
                    />
                  </label>
                ))}
              </div>

              <label className="block text-xs text-text-secondary-v4">
                SMS phone (E.164)
                <input
                  value={prefs.phone_e164}
                  disabled={!channels.smsConfigured || prefsSaving}
                  onChange={(e) => setPrefs((prev) => ({ ...prev, phone_e164: e.target.value }))}
                  placeholder="+15551234567"
                  className="mt-1 w-full rounded border border-hairline bg-background px-3 py-2 text-sm disabled:opacity-60"
                />
              </label>
              <ConsoleBtn
                disabled={!channels.smsConfigured || prefsSaving}
                onClick={() => void savePrefs(prefs)}
              >
                Save phone
              </ConsoleBtn>
            </>
          ) : null}

          <p className="text-[10px] text-text-muted-v4 leading-relaxed">
            Critical security alerts are always emailed. SMS needs Twilio env; browser push needs VAPID keys on the app
            plus a service worker. Questions: {CONTACT.email.support}.
          </p>
        </PanelCard>
      ) : null}

      {leaf === 'channels' && !unknownLeaf ? (
        <PanelCard className="p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-text-primary-v4">Delivery channels</h2>
            <p className="text-xs text-text-secondary-v4 mt-1">
              Channel status is read from this deployment. Unconfigured push and SMS stay unavailable.
            </p>
          </div>
          {!prefsLoaded ? (
            <p className="inline-flex items-center gap-2 text-xs text-text-secondary-v4">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading stored preferences…
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted-v4">
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Account flag</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-hairline">
                    <td className="py-2 pr-3 text-text-primary-v4">Email</td>
                    <td className="py-2 pr-3">{channels.mailReady ? 'mail transport ready' : 'unavailable until mail is configured'}</td>
                    <td className="py-2">{prefs.email_enabled ? 'on' : 'off'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <td className="py-2 pr-3 text-text-primary-v4">Browser push</td>
                    <td className="py-2 pr-3">
                      {channels.pushConfigured ? 'VAPID configured' : 'unavailable until VAPID keys are set'}
                    </td>
                    <td className="py-2">{channels.pushConfigured && prefs.push_enabled ? 'on' : 'unavailable'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <td className="py-2 pr-3 text-text-primary-v4">SMS</td>
                    <td className="py-2 pr-3">
                      {channels.smsConfigured ? 'Twilio configured' : 'unavailable until Twilio is configured'}
                    </td>
                    <td className="py-2">{channels.smsConfigured && prefs.sms_enabled ? 'on' : 'unavailable'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {channels.pushConfigured ? (
            <ConsoleBtn
              onClick={() => {
                void subscribeBrowserPush()
                  .then((result) => setChannelNotice(result.reason))
                  .catch(() => setChannelNotice('Push subscribe failed.'));
              }}
            >
              Subscribe this browser
            </ConsoleBtn>
          ) : (
            <ConsoleEmpty title="Push unavailable" hint="VAPID keys are not configured on this deployment." />
          )}
          {channels.smsConfigured ? (
            <p className="text-xs text-text-secondary-v4">
              SMS phone: {prefs.phone_e164 || 'not stored'}. Save the number on Preferences.
            </p>
          ) : (
            <ConsoleEmpty title="SMS unavailable" hint="Twilio is not configured on this deployment." />
          )}
          {channelNotice ? <p className="text-xs text-text-secondary-v4">{channelNotice}</p> : null}
          <p className="text-[10px] text-text-muted-v4 leading-relaxed">
            Preference flags live on{' '}
            <Link href="/portal/notifications/preferences" className="text-signal underline">
              Preferences
            </Link>
            . Questions: {CONTACT.email.support}.
          </p>
        </PanelCard>
      ) : null}
    </div>
  );
}
