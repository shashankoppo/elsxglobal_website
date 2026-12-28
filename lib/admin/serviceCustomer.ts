/**
 * Resolve the customer identity shown on staff service and invoice desks.
 * Order.user_email is a denormalized copy. The live account email is the fallback.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { withPgClient } from '@/lib/db/pgFallback';

export const ORDER_CUSTOMER_SELECT =
  'id, user_id, user_email, status, billing_cycle, total, os_selection, server_location, payment_method, domain, created_at';

export function normalizeCustomerEmail(value: unknown): string {
  const email = String(value || '').trim().toLowerCase();
  return email.includes('@') ? email : '';
}

export async function loadAuthEmailsByUserId(
  admin: SupabaseClient,
  userIds: string[],
): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.map((id) => String(id || '').trim()).filter(Boolean))];
  const emails = new Map<string, string>();
  if (!ids.length) return emails;

  try {
    const rows = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, email FROM auth.users WHERE id = ANY($1::uuid[])`,
        [ids],
      );
      return (res.rows || []) as Array<{ id?: string; email?: string }>;
    });
    for (const row of rows) {
      const email = normalizeCustomerEmail(row.email);
      if (row.id && email) emails.set(String(row.id), email);
    }
  } catch {
    /* GoTrue fallback below */
  }

  const missing = ids.filter((id) => !emails.has(id)).slice(0, 40);
  for (const id of missing) {
    try {
      const { data } = await admin.auth.admin.getUserById(id);
      const email = normalizeCustomerEmail(data?.user?.email);
      if (email) emails.set(id, email);
    } catch {
      /* leave unresolved */
    }
  }
  return emails;
}

export async function findAuthUserIdByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<string> {
  const customerEmail = normalizeCustomerEmail(email);
  if (!customerEmail) return '';
  try {
    const row = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
        [customerEmail],
      );
      return res.rows?.[0] || null;
    });
    if (row?.id) return String(row.id);
  } catch {
    /* GoTrue fallback */
  }
  try {
    const { listAuthUsersPaged } = await import('@/lib/admin/ops-search');
    const users = await listAuthUsersPaged((opts) => admin.auth.admin.listUsers(opts));
    const found = users.find((user) => normalizeCustomerEmail(user.email) === customerEmail);
    return found?.id ? String(found.id) : '';
  } catch {
    return '';
  }
}

export async function ensureCustomerOrder(
  admin: SupabaseClient,
  opts: {
    userId: string;
    email: string;
    orderId?: string | null;
    planName?: string;
    tier?: string;
    domain?: string | null;
    hostname?: string | null;
  },
): Promise<string | null> {
  const email = normalizeCustomerEmail(opts.email);
  const existingId = String(opts.orderId || '').trim();
  if (existingId) {
    const { data: order } = await admin
      .from('hosting_orders')
      .select('id, user_id, user_email')
      .eq('id', existingId)
      .maybeSingle();
    if (order?.id) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), status: 'active' };
      if (!order.user_id) patch.user_id = opts.userId;
      if (email && !normalizeCustomerEmail(order.user_email)) patch.user_email = email;
      await admin.from('hosting_orders').update(patch).eq('id', existingId);
      return String(order.id);
    }
  }

  const { data: created, error } = await admin
    .from('hosting_orders')
    .insert({
      user_id: opts.userId,
      user_email: email || null,
      plan_name: opts.planName || 'Manual Dedicated Server',
      plan_tier: opts.tier || 'dedicated',
      billing_cycle: 'monthly',
      quantity: 1,
      subtotal: 0,
      tax_amount: 0,
      discount_amount: 0,
      total: 0,
      currency: 'INR',
      status: 'active',
      payment_method: 'manual',
      domain: opts.domain || opts.hostname || null,
      notes: 'Created from staff manual provision so the service stays linked to the customer.',
    })
    .select('id')
    .maybeSingle();
  if (error || !created?.id) return existingId || null;
  return String(created.id);
}

export function resolveServiceCustomerEmail(opts: {
  orderEmail?: unknown;
  userId?: unknown;
  emailByUser?: Map<string, string>;
  authEmails?: Map<string, string>;
}): string {
  const orderEmail = normalizeCustomerEmail(opts.orderEmail);
  if (orderEmail) return orderEmail;
  const userId = String(opts.userId || '');
  if (!userId) return '';
  return opts.emailByUser?.get(userId) || opts.authEmails?.get(userId) || '';
}

function hostKey(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

export function pickOrderForService(
  service: { order_id?: unknown; user_id?: unknown; hostname?: unknown; domain?: unknown },
  orders: Record<string, unknown>[],
): Record<string, unknown> | null {
  const orderId = String(service.order_id || '');
  if (orderId) {
    const direct = orders.find((order) => String(order.id || '') === orderId);
    if (direct) return direct;
  }
  const userId = String(service.user_id || '');
  if (!userId) return null;
  const mine = orders.filter((order) => String(order.user_id || '') === userId);
  const host = hostKey(service.hostname) || hostKey(service.domain);
  if (!host) return null;
  const matched = mine.filter((order) => {
    const domain = hostKey(order.domain);
    return domain && domain === host;
  });
  return matched.length === 1 ? matched[0] : null;
}
