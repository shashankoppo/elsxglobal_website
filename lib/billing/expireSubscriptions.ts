/**
 * Period-end expiry for subscriptions that will not auto-renew.
 * Auto-renew rows stay open so the renewal collector can invoice them.
 * Manual fulfillment suspends the stored service record; a live adapter
 * receives a suspend command when an external id is present.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { runAdminServiceCommand } from '@/lib/admin/serviceOps';

const EXPIRABLE = ['active', 'trialing', 'past_due', 'cancel_at_period_end', 'paused'];

export type ExpireResult = {
  scanned: number;
  expired: number;
  suspended: number;
  skipped: number;
};

export async function expireDueSubscriptions(
  admin: SupabaseClient,
  now = new Date(),
): Promise<ExpireResult> {
  const { data, error } = await admin
    .from('hosting_subscriptions')
    .select('id, user_id, service_id, status, auto_renew, current_period_end')
    .in('status', EXPIRABLE)
    .lte('current_period_end', now.toISOString())
    .limit(200);

  if (error) {
    throw new Error('Due subscriptions could not be loaded');
  }

  const rows = data || [];
  let expired = 0;
  let suspended = 0;
  let skipped = 0;

  for (const row of rows) {
    const autoRenew = row.auto_renew !== false && String(row.status || '') !== 'cancel_at_period_end';
    if (autoRenew && String(row.status || '') !== 'paused') {
      const periodEnd = row.current_period_end ? new Date(String(row.current_period_end)).getTime() : 0;
      const overdueMs = periodEnd ? now.getTime() - periodEnd : 0;
      const { data: openInvoice } = await admin
        .from('hosting_invoices')
        .select('id')
        .eq('subscription_id', row.id)
        .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
        .limit(1)
        .maybeSingle();
      if (openInvoice?.id && overdueMs >= 3 * 86_400_000 && String(row.status || '') !== 'past_due') {
        await admin
          .from('hosting_subscriptions')
          .update({ status: 'past_due', updated_at: now.toISOString() })
          .eq('id', row.id);
      }
      if (openInvoice?.id && overdueMs >= 7 * 86_400_000 && row.service_id) {
        const command = await runAdminServiceCommand(admin, { serviceId: String(row.service_id), command: 'suspend' });
        if (command.ok) suspended += 1;
      }
      skipped += 1;
      continue;
    }

    const { error: updErr } = await admin
      .from('hosting_subscriptions')
      .update({
        status: 'expired',
        auto_renew: false,
        updated_at: now.toISOString(),
      })
      .eq('id', row.id);
    if (updErr) {
      skipped += 1;
      continue;
    }
    expired += 1;

    const serviceId = row.service_id ? String(row.service_id) : '';
    if (!serviceId) continue;
    const command = await runAdminServiceCommand(admin, { serviceId, command: 'suspend' });
    if (command.ok) suspended += 1;
  }

  return { scanned: rows.length, expired, suspended, skipped };
}
