/**
 * Reseller order create — real hosting_orders with reseller_id.
 * Default: pending_payment → customer Razorpay.
 * wholesale_invoice + useCredit: credit drawdown → claim → fulfill (no fake bank).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError, InsufficientCreditError } from '@/lib/modules/errors';
import { getPlan } from '@/lib/platform/plan-registry';
import { drawdownCredit, postLedgerEntry } from './ledger';
import { quoteResellerOrderTax } from './order-tax';
import { getResellerById } from './service';
import { dispatchResellerWebhook } from './webhooks';
import { isResellerOrderLocation, isResellerOrderOs } from './order-options';

export type ResellerOrderCreateInput = {
  resellerId: string;
  planId: string;
  billingCycle?: 'monthly' | 'annual';
  customerUserId?: string;
  customerEmail?: string;
  domain?: string;
  location?: string;
  os?: string;
  /** Buyer billing country (ISO-2). Missing uses checkout default IN. */
  billingCountry?: string;
  billingRegion?: string;
  buyerGstin?: string;
  taxProfile?: string;
  /** When settlement_mode is wholesale_invoice, draw credit and claim immediately */
  useCredit?: boolean;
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
  billingCountry: string;
  taxProfile: string;
  customerUserId: string;
  customerEmail: string;
  status: string;
  paymentPath: 'razorpay' | 'wholesale_credit';
  claimed?: boolean;
};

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
  const plan = getPlan(input.planId);
  if (!plan) throw new DomainError('not_found', `Plan ${input.planId} not found`, 404);
  const location = String(input.location || 'pune').trim().toLowerCase();
  const os = String(input.os || 'ubuntu-22.04').trim().toLowerCase();
  if (!isResellerOrderLocation(location)) {
    throw new DomainError('validation', 'Choose a VaultHost self-serve deploy location: pune, delhi, or mumbai');
  }
  if (!isResellerOrderOs(os)) {
    throw new DomainError('validation', 'Choose a checkout operating system image');
  }

  const taxQuote = quoteResellerOrderTax({
    planId: input.planId,
    billingCycle: cycle,
    billingCountry: input.billingCountry,
    billingRegion: input.billingRegion,
    buyerGstin: input.buyerGstin,
    taxProfile: input.taxProfile,
  });
  const subtotalInr = taxQuote.subtotalInr;
  const taxInr = taxQuote.taxInr;
  const totalInr = taxQuote.totalInr;
  const totalPaise = taxQuote.totalPaise;

  const reseller = await getResellerById(admin, input.resellerId);
  if (!reseller || reseller.status !== 'active') {
    throw new DomainError('reseller_inactive', 'Reseller account is not active', 403);
  }
  if (reseller.license && reseller.license.allowed !== true) {
    throw new DomainError('license_expired', 'Reseller panel license is not active', 403);
  }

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

  const wantCredit = Boolean(input.useCredit);
  if (wantCredit && reseller.settlement_mode !== 'wholesale_invoice') {
    throw new DomainError(
      'validation',
      'Credit drawdown requires settlement_mode wholesale_invoice on the reseller account',
      400
    );
  }
  if (wantCredit) {
    const remaining =
      Number(reseller.credit_limit_paise || 0) - Number(reseller.credit_used_paise || 0);
    if (totalPaise > remaining) {
      throw new InsufficientCreditError('Insufficient wholesale credit for this order');
    }
  }

  const notes = {
    source: 'reseller_order_create',
    reseller_id: input.resellerId,
    os_selection: os,
    server_location: location,
    billing_cycle: cycle,
    payment_path: wantCredit ? 'wholesale_credit' : 'razorpay',
    tax_profile: taxQuote.taxProfileId,
    tax_rate: taxQuote.taxRate,
    billing_country: taxQuote.billingCountry,
    settlement_currency: 'INR',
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
    currency: 'INR',
    billing_country: taxQuote.billingCountry,
    tax_profile: taxQuote.taxProfileId,
    buyer_gstin: String(input.buyerGstin || '').trim() || null,
    place_of_supply: taxQuote.billingCountry === 'IN' ? 'IN' : taxQuote.billingCountry,
    domain: input.domain || null,
    os_selection: os,
    server_location: location,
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

  let orderRow = data;
  if (error || !orderRow) {
    if (error?.message && /payment_status/i.test(error.message)) {
      delete payload.payment_status;
      const retry = await admin
        .from('hosting_orders')
        .insert(payload)
        .select('id, total, tax_amount, subtotal, status')
        .single();
      if (retry.error || !retry.data) {
        throw new DomainError('validation', 'Unable to create hosting order', 503);
      }
      orderRow = retry.data;
    } else {
      throw new DomainError('validation', 'Unable to create hosting order', 503);
    }
  }

  const orderId = String(orderRow.id);
  let status = String(orderRow.status || 'pending_payment');
  let paymentPath: 'razorpay' | 'wholesale_credit' = 'razorpay';
  let claimed = false;

  if (wantCredit) {
    await drawdownCredit(admin, {
      resellerId: input.resellerId,
      orderId,
      amountPaise: totalPaise,
    });

    const { data: claimedRow, error: claimErr } = await admin.rpc('claim_order_for_fulfillment', {
      p_order_id: orderId,
    });
    if (claimErr) {
      const reversed = await postLedgerEntry(admin, {
        resellerId: input.resellerId,
        accountType: 'credit',
        entryType: 'repayment',
        amountPaise: -Math.abs(totalPaise),
        idempotencyKey: `credit:reversal:${orderId}`,
        referenceType: 'order',
        referenceId: orderId,
        note: 'Wholesale credit reversed because the order claim failed',
      }).catch(() => null);
      if (!reversed) {
        throw new DomainError('validation', 'Credit drawn, order claim failed, and the credit reversal did not save. Contact support with the order id.', 503);
      }
      throw new DomainError('validation', 'Credit drawn but order claim failed. The credit was reversed.', 503);
    }
    const claimedOk = Array.isArray(claimedRow) ? claimedRow[0] : claimedRow;
    if (claimedOk) {
      claimed = true;
      status = 'provisioning';
      paymentPath = 'wholesale_credit';
      try {
        const { fulfillOrder } = await import('@/lib/billing/orderFulfillment');
        await fulfillOrder(orderId, 'wholesale_credit', `credit:${orderId}`);
      } catch {
        /* fulfillment may be manual — order is claimed */
      }
    } else {
      await postLedgerEntry(admin, {
        resellerId: input.resellerId,
        accountType: 'credit',
        entryType: 'repayment',
        amountPaise: -Math.abs(totalPaise),
        idempotencyKey: `credit:reversal:${orderId}`,
        referenceType: 'order',
        referenceId: orderId,
        note: 'Wholesale credit reversed because the order claim did not win',
      });
      status = 'pending_payment';
      paymentPath = 'wholesale_credit';
    }
  }

  void dispatchResellerWebhook(admin, {
    resellerId: input.resellerId,
    event: 'order.created',
    data: {
      order_id: orderId,
      plan_id: plan.id,
      plan_name: plan.name,
      total_paise: totalPaise,
      customer_user_id: customerUserId,
      customer_email: customerEmail,
      status,
      payment_path: paymentPath,
    },
  }).catch(() => {});

  const { notifyResellerById } = await import('@/lib/partners/notifyPartner');
  void notifyResellerById(
    admin,
    input.resellerId,
    'orders',
    `Reseller order ${orderId.slice(0, 8)} created`,
    `${plan.name} for ${customerEmail} is ${status}. Customer pays from portal Billing unless wholesale credit claimed it.`
  );

  if (claimed) {
    void dispatchResellerWebhook(admin, {
      resellerId: input.resellerId,
      event: 'order.paid',
      data: {
        order_id: orderId,
        payment_path: 'wholesale_credit',
        total_paise: totalPaise,
      },
    }).catch(() => {});
  }

  return {
    orderId,
    planId: plan.id,
    planName: plan.name,
    billingCycle: cycle,
    totalInr: Number(orderRow.total),
    taxInr: Number(orderRow.tax_amount || taxInr),
    subtotalInr: Number(orderRow.subtotal || subtotalInr),
    totalPaise,
    billingCountry: taxQuote.billingCountry,
    taxProfile: taxQuote.taxProfileId,
    customerUserId,
    customerEmail,
    status,
    paymentPath,
    claimed,
  };
}
