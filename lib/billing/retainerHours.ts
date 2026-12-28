/**
 * Retainer hour burn-down — allocates monthly hours from retainer SKUs and logs burns.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getPlan } from '@/lib/platform/plan-registry';

function periodBounds(now = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export async function ensureRetainerLedger(
  admin: SupabaseClient,
  input: {
    userId: string;
    planId: string;
    serviceId?: string | null;
    orderId?: string | null;
  }
): Promise<{ id: string; hours_included: number; hours_used: number } | null> {
  const plan = getPlan(input.planId);
  const hours = Number(plan?.retainer_hours_monthly || 0);
  if (!plan || plan.category !== 'retainer' || hours <= 0) return null;

  const { start, end } = periodBounds();
  const { data: existing } = await admin
    .from('retainer_hour_ledgers')
    .select('id, hours_included, hours_used')
    .eq('user_id', input.userId)
    .eq('plan_id', input.planId)
    .eq('period_start', start)
    .maybeSingle();

  if (existing?.id) {
    return {
      id: String(existing.id),
      hours_included: Number(existing.hours_included),
      hours_used: Number(existing.hours_used),
    };
  }

  const { data: created, error } = await admin
    .from('retainer_hour_ledgers')
    .insert({
      user_id: input.userId,
      service_id: input.serviceId || null,
      order_id: input.orderId || null,
      plan_id: input.planId,
      period_start: start,
      period_end: end,
      hours_included: hours,
      hours_used: 0,
      status: 'open',
    })
    .select('id, hours_included, hours_used')
    .maybeSingle();

  if (error || !created?.id) {
    throw new Error(error?.message || 'Failed to open retainer ledger');
  }
  return {
    id: String(created.id),
    hours_included: Number(created.hours_included),
    hours_used: Number(created.hours_used),
  };
}

export async function burnRetainerHours(
  admin: SupabaseClient,
  input: {
    ledgerId: string;
    hours: number;
    note?: string;
    createdBy?: string | null;
    ticketId?: string | null;
  }
): Promise<{ hours_used: number; hours_included: number; remaining: number }> {
  const burn = Math.round(Number(input.hours) * 100) / 100;
  if (!(burn > 0)) throw new Error('hours must be positive');

  const { data: ledger, error } = await admin
    .from('retainer_hour_ledgers')
    .select('id, hours_included, hours_used, status')
    .eq('id', input.ledgerId)
    .maybeSingle();

  if (error || !ledger?.id) throw new Error('Retainer ledger not found');
  if (ledger.status === 'closed') throw new Error('Retainer ledger is closed');

  const used = Number(ledger.hours_used) + burn;
  const included = Number(ledger.hours_included);
  const status = used >= included ? 'exhausted' : 'open';

  const { error: entryErr } = await admin.from('retainer_hour_entries').insert({
    ledger_id: input.ledgerId,
    hours: burn,
    note: input.note || null,
    ticket_id: input.ticketId || null,
    created_by: input.createdBy || null,
  });
  if (entryErr) throw new Error(entryErr.message);

  const { error: updErr } = await admin
    .from('retainer_hour_ledgers')
    .update({
      hours_used: used,
      status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.ledgerId);
  if (updErr) throw new Error(updErr.message);

  return {
    hours_used: used,
    hours_included: included,
    remaining: Math.max(0, included - used),
  };
}

export async function listOpenRetainerLedgers(client: SupabaseClient) {
  const { data, error } = await client
    .from('retainer_hour_ledgers')
    .select('id, user_id, plan_id, period_start, period_end, hours_included, hours_used, status, service_id')
    .order('period_end', { ascending: true })
    .limit(200);
  if (error) throw new Error('Unable to load retainer hours');
  return data || [];
}

export async function listUserRetainerLedgers(client: SupabaseClient, userId: string, ownerIds?: string[]) {
  const ids = ownerIds?.length ? ownerIds : [userId];
  const { data, error } = await client
    .from('retainer_hour_ledgers')
    .select('id, plan_id, period_start, period_end, hours_included, hours_used, status, service_id')
    .in('user_id', ids)
    .order('period_start', { ascending: false })
    .limit(24);
  if (error) throw new Error('Unable to load retainer hours');
  return data || [];
}

/** After retainer order claim — open current-period ledger. */
export async function openLedgerForRetainerOrder(
  admin: SupabaseClient,
  order: { user_id?: string | null; plan_id?: string | null; id?: string | null },
  serviceId?: string | null
): Promise<void> {
  if (!order.user_id || !order.plan_id) return;
  const plan = getPlan(String(order.plan_id));
  if (!plan || plan.category !== 'retainer') return;
  await ensureRetainerLedger(admin, {
    userId: String(order.user_id),
    planId: String(order.plan_id),
    serviceId: serviceId || null,
    orderId: order.id ? String(order.id) : null,
  });
}
