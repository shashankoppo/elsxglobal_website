/**
 * Event → condition → action automation. Rules are admin-configurable.
 * Each action produces a live end resource: collection link, escalated ticket,
 * welcome mail, or a tighter access-rate throttle.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { publishBusEvent } from '@/lib/bus/eventBus';
import { publishedSiteOrigin } from '@/lib/platform/publicSite';

export type AutomationEvent = {
  trigger: string;
  payload?: Record<string, unknown>;
};

export const DEFAULT_AUTOMATION_RULES = [
  {
    name: 'Payment failure retry and notify',
    trigger_event: 'billing.payment_failed',
    condition: {},
    action_type: 'notify_and_collect',
    action_payload: { notify: true, retry: true },
  },
  {
    name: 'Ticket SLA escalate',
    trigger_event: 'ops.sla_breach',
    condition: {},
    action_type: 'escalate_ticket',
    action_payload: { priority: 'urgent' },
  },
  {
    name: 'Signup welcome',
    trigger_event: 'user.signup',
    condition: {},
    action_type: 'welcome_mail',
    action_payload: {},
  },
  {
    name: 'Quota exhaustion warn',
    trigger_event: 'quota.exhausted',
    condition: {},
    action_type: 'warn_and_throttle',
    action_payload: { notify: true },
  },
] as const;

type AutoClient = Pick<SupabaseClient, 'from'>;

function conditionMatches(condition: Record<string, unknown>, payload: Record<string, unknown>): boolean {
  return Object.entries(condition || {}).every(([key, value]) => {
    if (value == null || value === '') return true;
    return String(payload[key] ?? '') === String(value);
  });
}

function triggerAlias(eventType: string): string {
  if (eventType === 'user.onboarded' || eventType === 'user.signup') return 'user.signup';
  return eventType;
}

export async function ensureDefaultAutomationRules(admin: AutoClient): Promise<void> {
  try {
    const { data } = await admin.from('automation_rules').select('id').limit(1);
    if (data && data.length) return;
    await admin.from('automation_rules').insert(
      DEFAULT_AUTOMATION_RULES.map((rule) => ({
        ...rule,
        enabled: true,
      }))
    );
  } catch {
    /* table exists after migration */
  }
}

async function notifyStaff(
  admin: AutoClient,
  input: { eventKey: string; title: string; message: string; href: string; severity?: string }
) {
  try {
    const { data: staff } = await admin.from('admin_users').select('user_id, is_active');
    const rows = (staff || [])
      .filter((row: { user_id?: string; is_active?: boolean }) => row.user_id && row.is_active !== false)
      .map((row: { user_id: string }) => ({
        user_id: row.user_id,
        event_key: input.eventKey,
        category: 'ops',
        type: 'automation',
        title: input.title,
        message: input.message,
        severity: input.severity || 'warning',
        href: input.href,
      }));
    if (rows.length) {
      await admin.from('admin_notifications').upsert(rows, { onConflict: 'user_id,event_key', ignoreDuplicates: true });
    }
  } catch {
    /* optional */
  }
}

async function executeAction(
  admin: AutoClient,
  actionType: string,
  actionPayload: Record<string, unknown>,
  event: AutomationEvent
): Promise<string> {
  const payload = event.payload || {};

  if (actionType === 'notify_and_collect') {
    const orderId = String(payload.orderId || payload.order_id || '');
    let detail = 'Staff notified of payment failure';
    if (orderId) {
      try {
        const { createFailedPaymentCollectionLink } = await import('@/lib/billing/failedPaymentRetry');
        const result = await createFailedPaymentCollectionLink(admin as never, orderId);
        if (result.ok) detail = `Collection link issued for order ${orderId}`;
        else detail = result.error || detail;
      } catch (err) {
        detail = err instanceof Error ? err.message : detail;
      }
    }
    await notifyStaff(admin, {
      eventKey: `automation.payment_failed.${orderId || 'unknown'}`,
      title: 'Payment failed — collection queued',
      message: detail,
      href: orderId ? `/admin/orders/?q=${encodeURIComponent(orderId)}` : '/admin/orders/',
      severity: 'critical',
    });
    return detail;
  }

  if (actionType === 'escalate_ticket') {
    const ticketId = String(payload.ticketId || payload.ticket_id || payload.recordId || '');
    if (!ticketId) return 'SLA event had no ticket id';
    const priority = String(actionPayload.priority || 'urgent');
    let assignedTo = String(actionPayload.assigned_to || payload.assigned_to || '').trim();
    if (!assignedTo) {
      try {
        const { data: support } = await admin
          .from('admin_users')
          .select('email, role, is_active')
          .in('role', ['support_admin', 'admin', 'master'])
          .eq('is_active', true)
          .limit(1);
        assignedTo = String(support?.[0]?.email || '');
      } catch {
        assignedTo = '';
      }
    }
    const patch: Record<string, unknown> = {
      priority,
      updated_at: new Date().toISOString(),
    };
    if (assignedTo) patch.assigned_to = assignedTo;
    const { error } = await admin.from('support_tickets').update(patch).eq('id', ticketId);
    if (error) return 'Ticket could not be escalated';
    await notifyStaff(admin, {
      eventKey: `automation.sla.${ticketId}`,
      title: 'Ticket escalated after SLA breach',
      message: `${ticketId} → ${priority}${assignedTo ? ` · ${assignedTo}` : ''}`,
      href: `/admin/tickets/?q=${encodeURIComponent(ticketId)}`,
      severity: 'critical',
    });
    return `Escalated ${ticketId}`;
  }

  if (actionType === 'welcome_mail') {
    if (payload.mailed === true) return 'Welcome mail already sent by the originating desk';
    const email = String(payload.email || payload.to || '').trim().toLowerCase();
    if (!email.includes('@')) return 'Signup event had no email';
    const { emitMailEvent } = await import('@/lib/mail');
    const site = publishedSiteOrigin();
    const sent = await emitMailEvent('account_onboarded', {
      to: email,
      name: String(payload.name || payload.full_name || email),
      href: `${site.replace(/\/$/, '')}/portal/reset-password/`,
    });
    return sent.sent ? `Welcome mail sent to ${email}` : sent.error || 'Welcome mail queued or skipped';
  }

  if (actionType === 'warn_and_throttle') {
    const userId = String(payload.userId || payload.user_id || '');
    if (userId) {
      try {
        await admin.from('access_rate_policies').upsert(
          {
            scope: 'user',
            scope_key: userId,
            api_rpm: 10,
            notes: 'Automation throttle after quota exhaustion',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'scope,scope_key' }
        );
      } catch {
        /* rates table may lag migration */
      }
    }
    await notifyStaff(admin, {
      eventKey: `automation.quota.${userId || payload.allocationId || 'unknown'}`,
      title: 'Quota exhausted',
      message: userId ? `User ${userId} was warned and API rate was throttled.` : 'A quota allocation is exhausted.',
      href: '/admin/allocations/',
      severity: 'warning',
    });
    return userId ? `Throttled ${userId}` : 'Quota warning recorded';
  }

  if (actionType === 'notify_staff') {
    await notifyStaff(admin, {
      eventKey: `automation.notify.${event.trigger}.${String(payload.recordId || Date.now())}`,
      title: String(actionPayload.title || `Automation: ${event.trigger}`),
      message: String(actionPayload.message || JSON.stringify(payload).slice(0, 180)),
      href: String(actionPayload.href || '/admin/automation/'),
    });
    return 'Staff notified';
  }

  return `No executor for ${actionType}`;
}

export async function runAutomationForEvent(admin: AutoClient, event: AutomationEvent): Promise<number> {
  if (event.trigger.startsWith('automation.')) return 0;
  await ensureDefaultAutomationRules(admin);
  let ran = 0;
  try {
    const trigger = triggerAlias(event.trigger);
    const { data: rules } = await admin
      .from('automation_rules')
      .select('*')
      .eq('enabled', true)
      .eq('trigger_event', trigger);
    for (const rule of rules || []) {
      const condition = (rule.condition || {}) as Record<string, unknown>;
      if (!conditionMatches(condition, event.payload || {})) continue;
      const recordKey = String(
        (event.payload || {}).recordId ||
          (event.payload || {}).ticketId ||
          (event.payload || {}).ticket_id ||
          (event.payload || {}).orderId ||
          (event.payload || {}).order_id ||
          (event.payload || {}).userId ||
          (event.payload || {}).allocationId ||
          ''
      );
      if (recordKey) {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: prior } = await admin
          .from('automation_runs')
          .select('id, payload, created_at')
          .eq('rule_id', rule.id)
          .eq('status', 'completed')
          .gte('created_at', since)
          .limit(40);
        const already = (prior || []).some((run: { payload?: Record<string, unknown> }) => {
          const payload = run.payload || {};
          return [payload.recordId, payload.ticketId, payload.ticket_id, payload.orderId, payload.order_id, payload.userId, payload.allocationId]
            .map((value) => String(value || ''))
            .includes(recordKey);
        });
        if (already) continue;
      }
      const detail = await executeAction(
        admin,
        String(rule.action_type),
        (rule.action_payload || {}) as Record<string, unknown>,
        event
      );
      await admin.from('automation_runs').insert({
        rule_id: rule.id,
        trigger_event: trigger,
        status: 'completed',
        detail,
        payload: event.payload || {},
      });
      await publishBusEvent(
        admin,
        {
          channel: 'automation',
          eventType: `automation.${rule.action_type}`,
          modelId: 'automation.rule',
          recordId: String(rule.id),
          payload: { trigger, detail, ...(event.payload || {}) },
        },
        { skipAutomation: true }
      );
      ran += 1;
    }
  } catch {
    return ran;
  }
  return ran;
}

export async function listAutomationRules(admin: AutoClient) {
  await ensureDefaultAutomationRules(admin);
  const { data: rules, error } = await admin
    .from('automation_rules')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw new Error('Automation rules could not be loaded');
  const { data: runs } = await admin
    .from('automation_runs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(40);
  return { rules: rules || [], runs: runs || [] };
}

export async function saveAutomationRule(
  admin: AutoClient,
  input: {
    id?: string;
    name: string;
    enabled?: boolean;
    trigger_event: string;
    condition?: Record<string, unknown>;
    action_type: string;
    action_payload?: Record<string, unknown>;
    createdBy?: string | null;
  }
) {
  const name = String(input.name || '').trim();
  if (name.length < 2) throw new Error('Rule name is required');
  const row = {
    name,
    enabled: input.enabled !== false,
    trigger_event: String(input.trigger_event || '').trim(),
    condition: input.condition || {},
    action_type: String(input.action_type || '').trim(),
    action_payload: input.action_payload || {},
    updated_at: new Date().toISOString(),
  };
  if (!row.trigger_event || !row.action_type) throw new Error('Trigger and action are required');
  if (input.id) {
    const { data, error } = await admin.from('automation_rules').update(row).eq('id', input.id).select('*').maybeSingle();
    if (error || !data) throw new Error('Rule could not be updated');
    return data;
  }
  const { data, error } = await admin
    .from('automation_rules')
    .insert({ ...row, created_by: input.createdBy || null })
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error('Rule could not be saved');
  return data;
}

export async function deleteAutomationRule(admin: AutoClient, id: string) {
  const { error } = await admin.from('automation_rules').delete().eq('id', id);
  if (error) throw new Error('Rule could not be deleted');
}
