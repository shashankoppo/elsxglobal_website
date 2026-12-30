import type {
  AlertChannel,
  AlertComparator,
  AlertConditionKind,
  AlertMetricField,
  AlertRuleInput,
} from '@/lib/alerts/types';

const KINDS = new Set<AlertConditionKind>(['metric', 'notification']);
const COMPARATORS = new Set<AlertComparator>(['gte', 'gt', 'lte', 'lt', 'eq']);
const CHANNELS = new Set<AlertChannel>(['in_app', 'email']);
const FIELDS = new Set<AlertMetricField>(['amount_paise', 'quantity']);
const TYPES = new Set(['system', 'billing', 'security', 'support', 'offer', 'renewal']);
const SEVERITIES = new Set(['info', 'success', 'warn', 'error']);

function asTrimmed(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function parseAlertRuleInput(body: Record<string, unknown>): { ok: true; value: AlertRuleInput } | { ok: false; error: string } {
  const name = asTrimmed(body.name, 80);
  if (!name) return { ok: false, error: 'Name is required' };

  const kindRaw = asTrimmed(body.condition_kind, 32) as AlertConditionKind;
  if (!KINDS.has(kindRaw)) return { ok: false, error: 'Condition must be metric or notification' };

  const threshold = Number(body.threshold);
  if (!Number.isFinite(threshold)) return { ok: false, error: 'Threshold must be a number' };

  const channelRaw = (asTrimmed(body.channel, 16) || 'in_app') as AlertChannel;
  if (!CHANNELS.has(channelRaw)) return { ok: false, error: 'Channel must be in_app or email' };

  const comparatorRaw = (asTrimmed(body.comparator, 8) || 'gte') as AlertComparator;
  if (!COMPARATORS.has(comparatorRaw)) return { ok: false, error: 'Comparator is invalid' };

  const cooldown = body.cooldown_seconds == null ? 3600 : Number(body.cooldown_seconds);
  if (!Number.isFinite(cooldown) || cooldown < 60 || cooldown > 86400) {
    return { ok: false, error: 'Cooldown must be between 60 and 86400 seconds' };
  }

  if (kindRaw === 'metric') {
    const product = asTrimmed(body.metric_product, 64) || null;
    const fieldRaw = (asTrimmed(body.metric_field, 32) || 'amount_paise') as AlertMetricField;
    if (!FIELDS.has(fieldRaw)) return { ok: false, error: 'Metric field must be amount_paise or quantity' };
    const windowDays = body.metric_window_days == null ? 30 : Number(body.metric_window_days);
    if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 90) {
      return { ok: false, error: 'Metric window must be 1 to 90 days' };
    }
    return {
      ok: true,
      value: {
        name,
        condition_kind: 'metric',
        metric_product: product,
        metric_field: fieldRaw,
        metric_window_days: windowDays,
        comparator: comparatorRaw,
        threshold,
        channel: channelRaw,
        cooldown_seconds: cooldown,
      },
    };
  }

  const type = asTrimmed(body.notification_type, 32) || null;
  if (type && !TYPES.has(type)) return { ok: false, error: 'Notification type is invalid' };
  const severity = asTrimmed(body.notification_severity, 16) || null;
  if (severity && !SEVERITIES.has(severity)) return { ok: false, error: 'Notification severity is invalid' };

  return {
    ok: true,
    value: {
      name,
      condition_kind: 'notification',
      notification_type: type,
      notification_severity: severity,
      notification_unread_only: Boolean(body.notification_unread_only),
      comparator: comparatorRaw,
      threshold,
      channel: channelRaw,
      cooldown_seconds: cooldown,
    },
  };
}
