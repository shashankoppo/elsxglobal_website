'use client';

import { useState, useEffect, useCallback } from 'react';
import { Bell, Check, Clock, Info, CheckCircle, AlertCircle, Settings } from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { EcosystemMonitorBanner } from '@/components/portal/EcosystemMonitorBanner';

const DESK_WORKFLOW_ID = 'alerts';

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

export default function NotificationsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pushConfigured, setPushConfigured] = useState(false);
  const [smsHint, setSmsHint] = useState(false);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [rulesError, setRulesError] = useState('');
  const [rulesLoading, setRulesLoading] = useState(true);
  const [mailReady, setMailReady] = useState(false);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleNotice, setRuleNotice] = useState('');

  const fetchNotifications = useCallback(async () => {
    try {
      const [listRes, prefsRes, pushRes, alertsRes] = await Promise.all([
        fetch('/api/portal/notifications', { cache: 'no-store' }),
        fetch('/api/portal/notification-preferences', { cache: 'no-store' }),
        fetch('/api/portal/push', { cache: 'no-store' }),
        fetch('/api/portal/alerts', { cache: 'no-store' }),
      ]);
      if (alertsRes.status === 401) {
        setRules([]);
        setRulesError('');
        setRulesLoading(false);
      } else if (!alertsRes.ok) {
        const alertsJson = await alertsRes.json().catch(() => ({}));
        const message =
          alertsJson?.error?.message || alertsJson?.error || 'Alert rules could not be loaded.';
        setRules([]);
        setRulesError(String(message));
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
        setMailReady(Boolean(payload?.mailReady));
        setRulesError('');
        setRulesLoading(false);
      }
      const pushJson = pushRes.ok ? await pushRes.json().catch(() => ({})) : {};
      setPushConfigured(Boolean(pushJson?.data?.configured || pushJson?.configured || pushJson?.data?.publicKey || pushJson?.publicKey));
      setSmsHint(Boolean(prefs.sms_enabled));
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
          setSmsHint(Boolean(p.sms_enabled));
        }
      }
    } catch (e) {
      console.warn('Real notifications fetch error:', e);
      setNotifications([]);
      setLoadError('Notifications could not be loaded.');
      setRules([]);
      setRulesError('Alert rules could not be loaded.');
      setRulesLoading(false);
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
            <Bell className="h-6 w-6 text-signal" /> Alerts and notifications
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5">
            Alarm rules evaluate stored usage and inbox rows. The inbox below still lists account notices.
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

      <EcosystemMonitorBanner />

      <ProviderStatusBanner
        connected={!loadError}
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
        connected={pushConfigured}
        provider="Browser push"
        detail="Push delivery needs VAPID keys and a service worker. Inbox rows still load when push is off."
      />
      <ProviderStatusBanner
        connected={mailReady}
        provider="Email channel"
        detail="Email delivery uses the existing mail path when a transport is configured. In-app delivery still writes an inbox row."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Inbox" value={loading || loadError ? null : notifications.length} />
        <HonestMeter label="Unread" value={loading || loadError ? null : notifications.filter((row) => !row.read).length} />
        <HonestMeter label="Rules" value={rulesLoading || rulesError ? null : rules.length} />
        <HonestMeter
          label="Last fire"
          value={
            rulesLoading || rulesError
              ? null
              : rules.some((row) => row.last_fired_at)
                ? formatLastFire(rules.find((row) => row.last_fired_at)?.last_fired_at || null)
                : null
          }
          unavailable="Empty until a rule evaluates true"
        />
      </div>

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
                const res = await fetch('/api/portal/alerts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(body),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) {
                  setRuleNotice(String(json?.error?.message || json?.error || 'Alert rule could not be saved.'));
                  return;
                }
                setRuleDraft(DEFAULT_RULE_DRAFT);
                setRuleNotice('Rule saved. Last fire stays empty until stored data matches.');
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
              <option value="email">Email{mailReady ? '' : ' (mail path when configured)'}</option>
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
          <p className="text-xs text-text-secondary-v4">Loading rules…</p>
        ) : rulesError ? (
          <p className="text-xs text-text-secondary-v4">{rulesError}</p>
        ) : rules.length === 0 ? (
          <p className="text-xs text-text-secondary-v4">No alarm rules yet. Empty stays empty until you create one.</p>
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
                    <td className="py-2">
                      <button
                        type="button"
                        className="text-signal"
                        onClick={() => {
                          void (async () => {
                            const res = await fetch('/api/portal/alerts', {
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      <h2 className="text-sm font-bold text-text-primary-v4">Inbox</h2>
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
