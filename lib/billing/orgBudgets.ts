/**
 * Organization monthly usage budgets + threshold alerts.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyUser } from '@/lib/notifications/notify';

function periodYm(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthBounds(d = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function upsertOrgBudget(
  admin: SupabaseClient,
  input: {
    orgId: string;
    monthlyLimitPaise: number;
    alertThresholdPercent?: number;
    softBlock?: boolean;
    notifyEmails?: string[];
    createdBy?: string | null;
  }
) {
  const limit = Math.round(Number(input.monthlyLimitPaise));
  if (!(limit > 0)) throw new Error('monthlyLimitPaise must be positive');
  const threshold = Math.min(100, Math.max(1, Number(input.alertThresholdPercent ?? 80)));

  const { data, error } = await admin
    .from('org_usage_budgets')
    .upsert(
      {
        org_id: input.orgId,
        monthly_limit_paise: limit,
        alert_threshold_percent: threshold,
        soft_block: Boolean(input.softBlock),
        notify_emails: input.notifyEmails || [],
        is_active: true,
        created_by: input.createdBy || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'org_id' }
    )
    .select('*')
    .maybeSingle();

  if (error || !data) throw new Error('Budget upsert failed');
  return data;
}

export async function getOrgBudget(admin: SupabaseClient, orgId: string) {
  const { data } = await admin
    .from('org_usage_budgets')
    .select('*')
    .eq('org_id', orgId)
    .eq('is_active', true)
    .maybeSingle();
  return data;
}

export async function sumOrgUsagePaise(
  admin: SupabaseClient,
  orgId: string,
  opts?: { start?: string; end?: string }
): Promise<number> {
  const bounds = monthBounds();
  const start = opts?.start || bounds.start;
  const end = opts?.end || bounds.end;

  const { data: rpcSum, error: rpcError } = await admin.rpc('org_month_usage_paise', {
    p_org_id: orgId,
    p_start: start,
    p_end: end,
  });
  if (!rpcError && rpcSum != null) return Number(rpcSum) || 0;

  // usage_records may be user-scoped; attribute via hosting_orders.org_id when present
  const { data: orders } = await admin
    .from('hosting_orders')
    .select('user_id')
    .eq('org_id', orgId)
    .limit(500);
  const userIds = Array.from(
    new Set((orders || []).map((o) => String(o.user_id || '')).filter(Boolean))
  );
  if (!userIds.length) return 0;

  const { data: rows } = await admin
    .from('usage_records')
    .select('amount_paise, user_id, created_at')
    .in('user_id', userIds)
    .gte('created_at', start)
    .lt('created_at', end)
    .limit(5000);

  return (rows || []).reduce((s, r) => s + Number(r.amount_paise || 0), 0);
}

export type BudgetCheckResult = {
  orgId: string;
  usedPaise: number;
  limitPaise: number;
  percent: number;
  overThreshold: boolean;
  softBlock: boolean;
  alerted: boolean;
};

export async function evaluateOrgBudget(
  admin: SupabaseClient,
  orgId: string
): Promise<BudgetCheckResult | null> {
  const budget = await getOrgBudget(admin, orgId);
  if (!budget) return null;
  const used = await sumOrgUsagePaise(admin, orgId);
  const limit = Number(budget.monthly_limit_paise);
  const percent = limit > 0 ? Math.round((used / limit) * 10000) / 100 : 0;
  const overThreshold = percent >= Number(budget.alert_threshold_percent);
  return {
    orgId,
    usedPaise: used,
    limitPaise: limit,
    percent,
    overThreshold,
    softBlock: Boolean(budget.soft_block) && percent >= 100,
    alerted: false,
  };
}

/** Scan all active budgets; notify org owners once per period when over threshold. */
export async function runOrgBudgetAlertCollector(
  admin: SupabaseClient
): Promise<{ scanned: number; alerted: number; skipped: number }> {
  const result = { scanned: 0, alerted: 0, skipped: 0 };
  const ym = periodYm();
  const { data: budgets } = await admin
    .from('org_usage_budgets')
    .select('*')
    .eq('is_active', true)
    .limit(200);

  for (const budget of budgets || []) {
    result.scanned += 1;
    const check = await evaluateOrgBudget(admin, String(budget.org_id));
    if (!check || !check.overThreshold) {
      result.skipped += 1;
      continue;
    }

    const { data: existing } = await admin
      .from('org_budget_alerts')
      .select('id')
      .eq('budget_id', budget.id)
      .eq('period_ym', ym)
      .maybeSingle();
    if (existing) {
      result.skipped += 1;
      continue;
    }

    const { error: insErr } = await admin.from('org_budget_alerts').insert({
      org_id: budget.org_id,
      budget_id: budget.id,
      period_ym: ym,
      percent_used: check.percent,
      used_paise: check.usedPaise,
      limit_paise: check.limitPaise,
    });
    if (insErr) {
      result.skipped += 1;
      continue;
    }

    const { data: owners } = await admin
      .from('organization_members')
      .select('user_id, role')
      .eq('org_id', budget.org_id)
      .in('role', ['owner', 'billing', 'operator'])
      .limit(20);

    for (const m of owners || []) {
      if (!m.user_id) continue;
      await notifyUser({
        userId: String(m.user_id),
        type: 'billing',
        title: 'Organization usage budget alert',
        message: `Usage is at ${check.percent}% of the ₹${Math.round(check.limitPaise / 100).toLocaleString('en-IN')} monthly budget.`,
        severity: check.percent >= 100 ? 'warn' : 'info',
        href: '/portal/organization',
        relatedType: 'org',
        relatedId: String(budget.org_id),
      });
    }
    result.alerted += 1;
  }

  return result;
}
