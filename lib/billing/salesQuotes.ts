/**
 * Lead → quote → checkout bridge. Quotes are staff-authored; customer converts via checkout.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getPlan } from '@/lib/platform/plan-registry';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'converted';

function quoteNumber(): string {
  return `Q-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export async function createSalesQuote(
  admin: SupabaseClient,
  input: {
    leadId?: string | null;
    userId?: string | null;
    orgId?: string | null;
    planId: string;
    billingCycle?: 'monthly' | 'annual';
    amountPaise?: number;
    notes?: string;
    validDays?: number;
    createdBy?: string | null;
    status?: QuoteStatus;
  }
) {
  const plan = getPlan(input.planId);
  if (!plan || plan.is_active === false) {
    throw new Error(`Unknown or inactive plan: ${input.planId}`);
  }
  const cycle = input.billingCycle || 'monthly';
  const amountPaise =
    input.amountPaise != null
      ? Math.round(input.amountPaise)
      : cycle === 'annual'
        ? plan.price_annual_paise * 12
        : plan.price_monthly_paise;
  const taxPaise = Math.round(amountPaise * 0.18);
  const totalPaise = amountPaise + taxPaise;
  const validUntil = new Date();
  validUntil.setUTCDate(validUntil.getUTCDate() + (input.validDays ?? 14));

  const { data, error } = await admin
    .from('sales_quotes')
    .insert({
      quote_number: quoteNumber(),
      lead_id: input.leadId || null,
      user_id: input.userId || null,
      org_id: input.orgId || null,
      status: input.status || 'draft',
      plan_id: input.planId,
      billing_cycle: cycle,
      amount_paise: amountPaise,
      tax_paise: taxPaise,
      total_paise: totalPaise,
      currency: 'INR',
      valid_until: validUntil.toISOString(),
      notes: input.notes || null,
      created_by: input.createdBy || null,
    })
    .select('*')
    .maybeSingle();

  if (error || !data) throw new Error(error?.message || 'Quote create failed');
  return data;
}

export async function updateSalesQuoteStatus(
  admin: SupabaseClient,
  quoteId: string,
  status: QuoteStatus,
  extras?: { checkoutOrderId?: string }
) {
  const payload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (extras?.checkoutOrderId) payload.checkout_order_id = extras.checkoutOrderId;
  const { data, error } = await admin
    .from('sales_quotes')
    .update(payload)
    .eq('id', quoteId)
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Quote update failed');
  return data;
}

export function quoteCheckoutHref(quote: {
  plan_id?: string | null;
  billing_cycle?: string | null;
  id?: string | null;
}): string {
  const plan = encodeURIComponent(String(quote.plan_id || ''));
  const billing = encodeURIComponent(String(quote.billing_cycle || 'monthly'));
  const qid = encodeURIComponent(String(quote.id || ''));
  return `/vaulthost/checkout?plan=${plan}&billing=${billing}&quote=${qid}`;
}
