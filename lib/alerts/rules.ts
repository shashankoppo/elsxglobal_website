import type { SupabaseClient } from '@supabase/supabase-js';
import { asRule } from '@/lib/alerts/evaluate';
import type { AlertRuleInput, AlertRuleRow } from '@/lib/alerts/types';

const RULE_SELECT =
  'id, user_id, name, enabled, condition_kind, metric_product, metric_field, metric_window_days, notification_type, notification_severity, notification_unread_only, comparator, threshold, channel, cooldown_seconds, last_fired_at, created_at, updated_at';

export function isMissingAlertRulesTable(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const message = String(error.message || '').toLowerCase();
  return error.code === '42P01' || message.includes('portal_alert_rules') || message.includes('does not exist');
}

export async function listAlertRules(
  session: SupabaseClient,
  userId: string
): Promise<{ rules: AlertRuleRow[]; error: string | null; missingTable: boolean }> {
  const { data, error } = await session
    .from('portal_alert_rules')
    .select(RULE_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return { rules: [], error: 'Alert rules could not be loaded', missingTable: isMissingAlertRulesTable(error) };
  }
  return {
    rules: ((data || []) as Record<string, unknown>[]).map(asRule),
    error: null,
    missingTable: false,
  };
}

export async function createAlertRule(
  session: SupabaseClient,
  userId: string,
  input: AlertRuleInput
): Promise<{ rule: AlertRuleRow | null; error: string | null }> {
  const { data, error } = await session
    .from('portal_alert_rules')
    .insert({
      user_id: userId,
      name: input.name,
      enabled: true,
      condition_kind: input.condition_kind,
      metric_product: input.metric_product || null,
      metric_field: input.condition_kind === 'metric' ? input.metric_field || 'amount_paise' : null,
      metric_window_days: input.metric_window_days || 30,
      notification_type: input.notification_type || null,
      notification_severity: input.notification_severity || null,
      notification_unread_only: Boolean(input.notification_unread_only),
      comparator: input.comparator || 'gte',
      threshold: input.threshold,
      channel: input.channel,
      cooldown_seconds: input.cooldown_seconds || 3600,
      last_fired_at: null,
    })
    .select(RULE_SELECT)
    .maybeSingle();

  if (error || !data) return { rule: null, error: 'Alert rule could not be saved' };
  return { rule: asRule(data as Record<string, unknown>), error: null };
}

export async function setAlertRuleEnabled(
  session: SupabaseClient,
  userId: string,
  id: string,
  enabled: boolean
): Promise<{ rule: AlertRuleRow | null; error: string | null }> {
  const { data, error } = await session
    .from('portal_alert_rules')
    .update({ enabled, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .select(RULE_SELECT)
    .maybeSingle();

  if (error) return { rule: null, error: 'Alert rule could not be updated' };
  if (!data) return { rule: null, error: 'Alert rule was not found' };
  return { rule: asRule(data as Record<string, unknown>), error: null };
}

export async function deleteAlertRule(
  session: SupabaseClient,
  userId: string,
  id: string
): Promise<{ deleted: boolean; error: string | null }> {
  const { data, error } = await session
    .from('portal_alert_rules')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) return { deleted: false, error: 'Alert rule could not be deleted' };
  if (!data) return { deleted: false, error: 'Alert rule was not found' };
  return { deleted: true, error: null };
}
