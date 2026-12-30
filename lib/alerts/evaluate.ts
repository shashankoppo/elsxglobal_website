import type { SupabaseClient } from '@supabase/supabase-js';
import { compareThreshold, inCooldown } from '@/lib/alerts/compare';
import type {
  AlertRuleRow,
  EvaluationContext,
  NotificationSample,
  RuleEvaluation,
  UsageSample,
} from '@/lib/alerts/types';
import { notifyUser } from '@/lib/notifications/notify';

const USAGE_LIMIT = 2000;
const NOTICE_LIMIT = 500;

function asRule(row: Record<string, unknown>): AlertRuleRow {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name || 'Alert rule'),
    enabled: Boolean(row.enabled),
    condition_kind: row.condition_kind === 'notification' ? 'notification' : 'metric',
    metric_product: row.metric_product ? String(row.metric_product) : null,
    metric_field: row.metric_field === 'quantity' ? 'quantity' : row.metric_field === 'amount_paise' ? 'amount_paise' : null,
    metric_window_days: Number(row.metric_window_days) || 30,
    notification_type: row.notification_type ? String(row.notification_type) : null,
    notification_severity: row.notification_severity ? String(row.notification_severity) : null,
    notification_unread_only: Boolean(row.notification_unread_only),
    comparator: (['gte', 'gt', 'lte', 'lt', 'eq'] as const).includes(row.comparator as never)
      ? (row.comparator as AlertRuleRow['comparator'])
      : 'gte',
    threshold: Number(row.threshold),
    channel: row.channel === 'email' ? 'email' : 'in_app',
    cooldown_seconds: Number(row.cooldown_seconds) || 3600,
    last_fired_at: row.last_fired_at ? String(row.last_fired_at) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

export function evaluateRule(rule: AlertRuleRow, ctx: EvaluationContext): RuleEvaluation {
  if (rule.condition_kind === 'metric') {
    if (ctx.usageError || ctx.usage == null) {
      return { ran: false, reason: ctx.usageError || 'usage_records could not be read' };
    }
    const since = Date.now() - rule.metric_window_days * 24 * 60 * 60 * 1000;
    const field = rule.metric_field === 'quantity' ? 'quantity' : 'amount_paise';
    const observed = ctx.usage.reduce((sum, row) => {
      const created = Date.parse(row.created_at);
      if (!Number.isFinite(created) || created < since) return sum;
      if (rule.metric_product && row.product_type !== rule.metric_product) return sum;
      return sum + Number(row[field] || 0);
    }, 0);
    return { ran: true, matched: compareThreshold(observed, rule.comparator, rule.threshold), observed };
  }

  if (ctx.notificationsError || ctx.notifications == null) {
    return { ran: false, reason: ctx.notificationsError || 'notifications could not be read' };
  }
  const observed = ctx.notifications.filter((row) => {
    if (rule.notification_type && row.type !== rule.notification_type) return false;
    if (rule.notification_severity && row.severity !== rule.notification_severity) return false;
    if (rule.notification_unread_only && row.read) return false;
    return true;
  }).length;
  return { ran: true, matched: compareThreshold(observed, rule.comparator, rule.threshold), observed };
}

async function loadUsage(session: SupabaseClient, userId: string): Promise<{ rows: UsageSample[] | null; error: string | null }> {
  const { data, error } = await session
    .from('usage_records')
    .select('product_type, quantity, amount_paise, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(USAGE_LIMIT);
  if (error) return { rows: null, error: 'usage_records could not be read' };
  return {
    rows: (data || []).map((row) => ({
      product_type: String(row.product_type || ''),
      quantity: Number(row.quantity || 0),
      amount_paise: Number(row.amount_paise || 0),
      created_at: String(row.created_at || ''),
    })),
    error: null,
  };
}

async function loadNotifications(
  session: SupabaseClient,
  userId: string
): Promise<{ rows: NotificationSample[] | null; error: string | null }> {
  const { data, error } = await session
    .from('notifications')
    .select('type, severity, read, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(NOTICE_LIMIT);
  if (error) return { rows: null, error: 'notifications could not be read' };
  return {
    rows: (data || []).map((row) => ({
      type: String(row.type || 'system'),
      severity: String(row.severity || 'info'),
      read: Boolean(row.read),
      created_at: String(row.created_at || ''),
    })),
    error: null,
  };
}

async function deliverFire(opts: {
  rule: AlertRuleRow;
  observed: number;
  userEmail: string | null;
}): Promise<void> {
  const { rule, observed, userEmail } = opts;
  const title = `Alert: ${rule.name}`;
  const message =
    rule.condition_kind === 'metric'
      ? `Stored usage matched ${rule.comparator} ${rule.threshold} (observed ${observed}).`
      : `Stored notifications matched ${rule.comparator} ${rule.threshold} (observed ${observed}).`;

  await notifyUser({
    userId: rule.user_id,
    type: 'system',
    title,
    message,
    severity: 'warn',
    href: '/portal/notifications',
    relatedType: 'alert_rule',
    relatedId: rule.id,
  });

  if (rule.channel === 'email' && userEmail) {
    const { emitMailEvent } = await import('@/lib/mail');
    await emitMailEvent('staff_notice', {
      to: userEmail,
      subject: title,
      message,
      href: '/portal/notifications',
    });
  }
}

export async function evaluateAlertRulesForUser(
  session: SupabaseClient,
  userId: string,
  userEmail: string | null
): Promise<{ evaluated: number; fired: number; skipped: number; unavailable: boolean }> {
  const result = { evaluated: 0, fired: 0, skipped: 0, unavailable: false };
  const { data, error } = await session
    .from('portal_alert_rules')
    .select('*')
    .eq('user_id', userId)
    .eq('enabled', true)
    .limit(100);

  if (error) {
    result.unavailable = true;
    return result;
  }

  const rules = ((data || []) as Record<string, unknown>[]).map(asRule);
  if (!rules.length) return result;

  const needsUsage = rules.some((rule) => rule.condition_kind === 'metric');
  const needsNotices = rules.some((rule) => rule.condition_kind === 'notification');
  const [usage, notices] = await Promise.all([
    needsUsage ? loadUsage(session, userId) : Promise.resolve({ rows: [] as UsageSample[], error: null }),
    needsNotices ? loadNotifications(session, userId) : Promise.resolve({ rows: [] as NotificationSample[], error: null }),
  ]);

  const ctx: EvaluationContext = {
    usage: usage.rows,
    notifications: notices.rows,
    usageError: usage.error,
    notificationsError: notices.error,
  };

  const nowIso = new Date().toISOString();

  for (const rule of rules) {
    const evaluation = evaluateRule(rule, ctx);
    if (!evaluation.ran) {
      result.skipped += 1;
      continue;
    }
    result.evaluated += 1;
    if (!evaluation.matched) continue;
    if (inCooldown(rule.last_fired_at, rule.cooldown_seconds)) continue;

    await deliverFire({ rule, observed: evaluation.observed, userEmail });
    const { error: updateError } = await session
      .from('portal_alert_rules')
      .update({ last_fired_at: nowIso, updated_at: nowIso })
      .eq('id', rule.id)
      .eq('user_id', userId);
    if (!updateError) result.fired += 1;
  }

  return result;
}

export { asRule };
