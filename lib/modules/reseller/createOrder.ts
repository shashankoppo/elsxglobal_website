/**
 * Reseller API order create — real hosting_orders row with reseller_id stamped.
 * Payment completes via Razorpay verify/webhook like portal checkout (not invented here).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { getPlan, validatePlanForOrder } from '@/lib/platform/plan-registry';

export type ResellerOrderCreateInput = {
  resellerId: string;
  planId: string;
  billingCycle?: 'monthly' | 'annual';
  customerUserId?: string;
  customerEmail?: string;
  domain?: string;
  location?: string;
  os?: string;
};

export type ResellerOrderCreateResult = {
  orderId: string;
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  totalInr: number;
  taxInr: number;
  subtotalInr: number;
  totalPaise: number;
  customerUserId: string;
  customerEmail: string;
  status: string;
};

function gstOn(subtotalInr: number): { tax: number; total: number } {
  const tax = Math.round(subtotalInr * 0.18 * 100) / 100;
  const total = Math.round((subtotalInr + tax) * 100) / 100;
  return { tax, total };
}

async function resolveUserIdByEmail(email: string): Promise<string | undefined> {
  const { withPgClient } = await import('@/lib/db/pgFallback');
  return withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);
}

export async function createResellerCustomerOrder(
  admin: SupabaseClient,
  input: ResellerOrderCreateInput
): Promise<ResellerOrderCreateResult> {
  const cycle = input.billingCycle === 'annual' ? 'annual' : 'monthly';
  const planCheck = validatePlanForOrder(input.planId, cycle);
  if (!planCheck.valid) {
    throw new DomainError('validation', planCheck.error || 'Invalid plan for order', 400);
  }

  const plan = getPlan(input.planId);
  if (!plan) throw new DomainError('not_found', `Plan ${input.planId} not found`, 404);

  const pricePaise =
    cycle === 'annual'
      ? Number(plan.price_annual_paise || 0) || plan.price_monthly_paise * 12
      : plan.price_monthly_paise;
  if (!pricePaise || pricePaise <= 0) {
    throw new DomainError('validation', 'Plan is not available for purchase', 400);
  }

  const subtotalInr = pricePaise / 100;
  const { tax: taxInr, total: totalInr } = gstOn(subtotalInr);
  const totalPaise = Math.round(totalInr * 100);

  let customerUserId = (input.customerUserId || '').trim();
  let customerEmail = (input.customerEmail || '').trim().toLowerCase();

  if (!customerUserId && customerEmail) {
    customerUserId = (await resolveUserIdByEmail(customerEmail)) || '';
  }
  if (!customerUserId) {
    throw new DomainError(
      'validation',
      'customer_user_id or customer_email of an existing portal user is required',
      400
    );
  }

  const { data: link } = await admin
    .from('reseller_customers')
    .select('customer_user_id')
    .eq('reseller_id', input.resellerId)
    .eq('customer_user_id', customerUserId)
    .maybeSingle();

  if (!link) {
    throw new DomainError(
      'tenant_isolation',
      'Customer is not linked to this reseller. Call link_customer or invite first.',
      403
    );
  }

  if (!customerEmail) {
    try {
      const { data: userRow } = await admin.auth.admin.getUserById(customerUserId);
      customerEmail = userRow.user?.email?.toLowerCase() || '';
    } catch {
      customerEmail = '';
    }
  }
  if (!customerEmail) {
    throw new DomainError('validation', 'Could not resolve customer email', 400);
  }

  const notes = {
    source: 'reseller_api_order_create',
    reseller_id: input.resellerId,
    os_selection: input.os || 'ubuntu-22.04',
    server_location: input.location || 'pune',
    billing_cycle: cycle,
  };

  const payload: Record<string, unknown> = {
    plan_id: plan.id,
    plan_name: plan.name,
    plan_tier: plan.tier,
    billing_cycle: cycle,
    term_months: cycle === 'annual' ? 12 : 1,
    subtotal: subtotalInr,
    discount_amount: 0,
    tax_amount: taxInr,
    total: totalInr,
    domain: input.domain || null,
    os_selection: input.os || 'ubuntu-22.04',
    server_location: input.location || 'pune',
    user_email: customerEmail,
    user_id: customerUserId,
    reseller_id: input.resellerId,
    notes: JSON.stringify(notes),
    status: 'pending_payment',
    payment_status: 'pending',
  };

  const { data, error } = await admin
    .from('hosting_orders')
    .insert(payload)
    .select('id, total, tax_amount, subtotal, status')
    .single();

  if (error || !data) {
    // Retry without payment_status if column missing on older DBs
    if (error?.message && /payment_status/i.test(error.message)) {
      delete payload.payment_status;
      const retry = await admin
        .from('hosting_orders')
        .insert(payload)
        .select('id, total, tax_amount, subtotal, status')
        .single();
      if (!retry.error && retry.data) {
        return {
          orderId: String(retry.data.id),
          planId: plan.id,
          planName: plan.name,
          billingCycle: cycle,
          totalInr: Number(retry.data.total),
          taxInr: Number(retry.data.tax_amount || taxInr),
          subtotalInr: Number(retry.data.subtotal || subtotalInr),
          totalPaise,
          customerUserId,
          customerEmail,
          status: String(retry.data.status || 'pending_payment'),
        };
      }
    }
    throw new DomainError('validation', 'Unable to create hosting order', 503);
  }

  return {
    orderId: String(data.id),
    planId: plan.id,
    planName: plan.name,
    billingCycle: cycle,
    totalInr: Number(data.total),
    taxInr: Number(data.tax_amount || taxInr),
    subtotalInr: Number(data.subtotal || subtotalInr),
    totalPaise,
    customerUserId,
    customerEmail,
    status: String(data.status || 'pending_payment'),
  };
}
