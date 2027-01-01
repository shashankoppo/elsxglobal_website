/**
 * Hosting subscriptions follow the server, not a second checkout product.
 * hosting_orders.total is INR rupees. Subscription rows keep amount as rupees
 * for invoice writers and amount_paise for ledger display.
 * A renewal payment extends that server. It does not charge a saved card by itself.
 */

export function addBillingPeriod(start: Date, cycle: string, termMonths?: number): Date {
  const next = new Date(start.getTime());
  if (cycle === 'annual') {
    const years = Math.min(10, Math.max(1, Math.round((Number(termMonths) || 12) / 12) || 1));
    next.setUTCFullYear(next.getUTCFullYear() + years);
  }
  else if (cycle === 'semi_annual') next.setUTCMonth(next.getUTCMonth() + 6);
  else {
    const months = Math.min(5, Math.max(1, Number(termMonths) || 1));
    next.setUTCMonth(next.getUTCMonth() + months);
  }
  return next;
}

/** True when the server period already moved past the invoice due date that opened this renewal. */
export function renewalPeriodApplied(serviceEnd: unknown, invoiceDue: unknown): boolean {
  const endMs = serviceEnd ? new Date(String(serviceEnd)).getTime() : NaN;
  const dueMs = invoiceDue ? new Date(String(invoiceDue)).getTime() : NaN;
  return Number.isFinite(endMs) && Number.isFinite(dueMs) && endMs > dueMs;
}

export function readRenewalServiceId(order: { renewal_service_id?: unknown; notes?: unknown }): string {
  const column = typeof order.renewal_service_id === 'string' ? order.renewal_service_id.trim() : '';
  if (column) return column;
  if (typeof order.notes !== 'string' || !order.notes.trim().startsWith('{')) return '';
  try {
    const parsed = JSON.parse(order.notes) as { renewal_service_id?: unknown };
    return typeof parsed.renewal_service_id === 'string' ? parsed.renewal_service_id.trim() : '';
  } catch {
    return '';
  }
}

type Admin = {
  from: (table: string) => any;
  rpc?: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export async function resolveTenantOrgId(admin: Admin, userId: string, explicitOrgId?: string | null): Promise<string | null> {
  if (explicitOrgId) return explicitOrgId;
  if (!userId) return null;
  const { data } = await admin
    .from('organization_members')
    .select('org_id')
    .eq('user_id', userId)
    .eq('status', 'active');
  const ids = Array.from(new Set((data || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean)));
  return ids.length === 1 ? String(ids[0]) : null;
}

export async function ensureHostingSubscription(
  admin: Admin,
  input: {
    userId: string;
    serviceId: string;
    orderId?: string | null;
    orgId?: string | null;
    planName: string;
    billingCycle?: string | null;
    termMonths?: number | null;
    amountPaise: number;
    periodEnd: string;
  }
) {
  const cycle = input.billingCycle || 'monthly';
  const payload = {
    user_id: input.userId,
    service_id: input.serviceId,
    order_id: input.orderId || null,
    org_id: input.orgId || null,
    plan_name: input.planName || 'VaultHost',
    billing_cycle: cycle,
    status: 'active',
    current_period_end: input.periodEnd,
    amount: Math.max(0, Math.round(input.amountPaise) / 100),
    amount_paise: Math.max(0, Math.round(input.amountPaise)),
    currency: 'INR',
    auto_renew: true,
    updated_at: new Date().toISOString(),
  };

  const { data: byService } = await admin
    .from('hosting_subscriptions')
    .select('id, auto_renew')
    .eq('service_id', input.serviceId)
    .maybeSingle();

  if (byService?.id) {
    await admin.from('hosting_subscriptions').update({
      order_id: payload.order_id,
      org_id: payload.org_id,
      plan_name: payload.plan_name,
      billing_cycle: payload.billing_cycle,
      current_period_end: payload.current_period_end,
      amount: payload.amount,
      amount_paise: payload.amount_paise,
      status: 'active',
      updated_at: payload.updated_at,
    }).eq('id', byService.id);
    return byService.id as string;
  }

  const { data: created, error } = await admin
    .from('hosting_subscriptions')
    .insert(payload)
    .select('id')
    .maybeSingle();
  if (error) console.warn('[subscription] insert skipped:', error.message);
  return (created?.id as string) || null;
}

export async function extendPaidRenewal(
  admin: Admin,
  input: {
    order: Record<string, unknown>;
    serviceId: string;
    paymentMethod: string;
    transactionId: string;
    settleInvoiceId?: string | null;
  }
) {
  const { data: service, error } = await admin
    .from('hosting_services')
    .select('id,user_id,org_id,plan_id,plan_name,tier,billing_cycle,next_renewal_at,renewal_date,order_id')
    .eq('id', input.serviceId)
    .maybeSingle();
  if (error || !service) return { success: false, error: 'Renewal server was not found' };
  if (service.user_id && input.order.user_id && service.user_id !== input.order.user_id) {
    return { success: false, error: 'Renewal server does not belong to this account' };
  }

  const cycle = String(input.order.billing_cycle || service.billing_cycle || 'monthly');
  const { isDomainService } = await import('@/lib/domains/registrarDesk');
  const invoiceRenewal = ['wallet_auto', 'razorpay_payment_link', 'staff_recorded'].includes(input.paymentMethod)
    && isDomainService(service as Record<string, unknown>);
  let termMonths = Number(input.order.term_months) || 1;
  if (invoiceRenewal) {
    const { domainInvoiceRenewal } = await import('@/lib/domains/registrarDesk');
    const priced = await domainInvoiceRenewal(admin, input.serviceId).catch(() => null);
    termMonths = (priced?.years || 1) * 12;
  }
  const currentEnd = service.next_renewal_at || service.renewal_date;

  try {
    const { mapPlanToLicenseSku } = await import('@/lib/licensing/skuMap');
    const licenseSku = mapPlanToLicenseSku(input.order.plan_id ? String(input.order.plan_id) : null);
    if (licenseSku) {
      const { issueLicenseForPaidOrder } = await import('@/lib/licensing/fulfillPaid');
      const licensed = await issueLicenseForPaidOrder(admin as never, {
        user_id: service.user_id || input.order.user_id,
        plan_id: input.order.plan_id,
        billing_cycle: cycle,
        term_months: termMonths,
      });
      if (!licensed.issued) {
        return { success: false, error: 'Paid license renewal could not extend the module license' };
      }
    }
  } catch (e) {
    console.error('[extendPaidRenewal] license extend failed', e instanceof Error ? e.message : e);
    const { mapPlanToLicenseSku } = await import('@/lib/licensing/skuMap');
    if (mapPlanToLicenseSku(input.order.plan_id ? String(input.order.plan_id) : null)) {
      return { success: false, error: 'Paid license renewal could not extend the module license' };
    }
  }

  let settleInvoiceId = String(input.settleInvoiceId || '').trim();
  let settleDueDate: unknown = currentEnd;
  if (!settleInvoiceId && input.order.id) {
    const { data: paidForOrder } = await admin
      .from('hosting_invoices')
      .select('id, status, due_date')
      .eq('order_id', input.order.id)
      .eq('status', 'paid')
      .limit(1);
    const paidRow = Array.isArray(paidForOrder) ? paidForOrder[0] : null;
    if (paidRow?.id) {
      if (!paidRow.due_date || renewalPeriodApplied(currentEnd, paidRow.due_date)) {
        return {
          success: true,
          message: 'Renewal already settled for this order.',
          serviceId: service.id as string,
        };
      }
      settleInvoiceId = String(paidRow.id);
      settleDueDate = paidRow.due_date;
    }
  }
  if (settleInvoiceId) {
    const { data: existingInv } = await admin
      .from('hosting_invoices')
      .select('id, status, due_date')
      .eq('id', settleInvoiceId)
      .maybeSingle();
    if (!existingInv?.id) {
      return { success: false, error: 'Renewal invoice could not be claimed' };
    }
    settleDueDate = existingInv.due_date || currentEnd;
    if (String(existingInv.status || '') === 'paid' && (!existingInv.due_date || renewalPeriodApplied(currentEnd, existingInv.due_date))) {
      return {
        success: true,
        message: 'Renewal invoice already settled.',
        serviceId: service.id as string,
      };
    }
  }

  const base = currentEnd ? new Date(String(currentEnd)) : new Date();
  const start = !Number.isNaN(base.getTime()) && base.getTime() > Date.now() ? base : new Date();
  const periodEnd = addBillingPeriod(start, cycle, termMonths).toISOString();

  let periodQuery = admin
    .from('hosting_services')
    .update({
      renewal_date: periodEnd,
      next_renewal_at: periodEnd,
      billing_cycle: cycle,
      updated_at: new Date().toISOString(),
    })
    .eq('id', service.id);
  if (service.next_renewal_at) periodQuery = periodQuery.eq('next_renewal_at', service.next_renewal_at);
  else if (service.renewal_date) periodQuery = periodQuery.eq('renewal_date', service.renewal_date);
  const { data: moved, error: periodErr } = await periodQuery.select('id').maybeSingle();
  if (periodErr) {
    return { success: false, error: 'Renewal period could not be extended' };
  }
  if (!moved?.id) {
    const { data: latest } = await admin
      .from('hosting_services')
      .select('next_renewal_at, renewal_date')
      .eq('id', service.id)
      .maybeSingle();
    const latestEnd = latest?.next_renewal_at || latest?.renewal_date;
    if (!renewalPeriodApplied(latestEnd, settleDueDate)) {
      return { success: false, error: 'Renewal period could not be extended' };
    }
  }

  const subscriptionId = await ensureHostingSubscription(admin, {
    userId: String(service.user_id || input.order.user_id),
    serviceId: service.id,
    orderId: String(input.order.id || ''),
    orgId: (service.org_id as string) || (input.order.org_id as string) || null,
    planName: String(service.plan_name || input.order.plan_name || 'VaultHost'),
    billingCycle: cycle,
    termMonths,
    amountPaise: Math.round(Number(input.order.total || 0) * 100),
    periodEnd,
  });

  if (settleInvoiceId) {
    const paidAt = new Date().toISOString();
    await admin
      .from('hosting_invoices')
      .update({
        status: 'paid',
        payment_method: input.paymentMethod,
        transaction_id: input.transactionId,
        paid_at: paidAt,
        updated_at: paidAt,
      })
      .eq('id', settleInvoiceId)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue', 'paid']);
    const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
    await writeTaxRecordForInvoice(admin as never, settleInvoiceId).catch(() => false);
  } else {
    const { allocateInvoiceNumber } = await import('@/lib/billing/invoiceSeries');
    const invoiceNumber = await allocateInvoiceNumber(admin as never, 'REN');
    const { data: createdRenewal } = await admin.from('hosting_invoices').insert({
      user_id: service.user_id || input.order.user_id,
      order_id: input.order.id,
      subscription_id: subscriptionId,
      invoice_number: invoiceNumber,
      amount: input.order.subtotal ?? input.order.total,
      tax_amount: input.order.tax_amount || 0,
      total: input.order.total,
      currency: 'INR',
      status: 'paid',
      payment_method: input.paymentMethod,
      transaction_id: input.transactionId,
      due_date: currentEnd || periodEnd,
      paid_at: new Date().toISOString(),
    }).select('id').maybeSingle();
    if (createdRenewal?.id) {
      const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
      await writeTaxRecordForInvoice(admin as never, String(createdRenewal.id)).catch(() => false);
    }
  }

  if (subscriptionId) {
    let voidOpen = admin
      .from('hosting_invoices')
      .update({ status: 'void', updated_at: new Date().toISOString() })
      .eq('subscription_id', subscriptionId)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue']);
    if (settleInvoiceId) voidOpen = voidOpen.neq('id', settleInvoiceId);
    await voidOpen;
  }

  if (invoiceRenewal && moved?.id) {
    const { renewDomainForInvoice } = await import('@/lib/domains/registrarDesk');
    await renewDomainForInvoice(admin, input.serviceId, settleInvoiceId || input.transactionId).catch((err) => {
      console.warn('[extendPaidRenewal] domain renewal warn:', err instanceof Error ? err.message : err);
    });
  }

  return {
    success: true,
    message: 'Renewal paid. The same server period was extended.',
    serviceId: service.id as string,
  };
}

export async function issueUpcomingRenewalInvoices(admin: Admin): Promise<{ opened: number }> {
  const horizon = new Date();
  horizon.setUTCDate(horizon.getUTCDate() + 8);
  const { data: subs } = await admin
    .from('hosting_subscriptions')
    .select('id,user_id,service_id,plan_name,amount,amount_paise,current_period_end,auto_renew,status')
    .eq('auto_renew', true)
    .lte('current_period_end', horizon.toISOString())
    .limit(200);

  let opened = 0;
  for (const sub of subs || []) {
    if (!sub.user_id || !sub.id) continue;
    if (['cancelled', 'expired', 'cancel_at_period_end', 'paused'].includes(String(sub.status || ''))) continue;
    const { data: open } = await admin
      .from('hosting_invoices')
      .select('id')
      .eq('subscription_id', sub.id)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
      .limit(1);
    if (open && open.length > 0) continue;
    const { allocateInvoiceNumber } = await import('@/lib/billing/invoiceSeries');
    const { loadUsageInvoiceBuyerTax, quoteInclusivePeriodTax, quoteUsageInvoiceTax } = await import('@/lib/billing/usageInvoice');
    const invoiceNumber = await allocateInvoiceNumber(admin as never, 'REN');
    const inclusiveInr = Number(sub.amount || 0) || Math.round(Number(sub.amount_paise || 0)) / 100;
    const buyer = await loadUsageInvoiceBuyerTax(admin as never, String(sub.user_id));
    let domainRenewal: { paise: number } | null = null;
    if (sub.service_id) {
      const { data: billed } = await admin.from('hosting_services').select('id, plan_id, plan_name, tier').eq('id', sub.service_id).maybeSingle();
      const { isDomainService, domainInvoiceRenewal } = await import('@/lib/domains/registrarDesk');
      if (billed && isDomainService(billed as Record<string, unknown>)) {
        domainRenewal = await domainInvoiceRenewal(admin, String(sub.service_id)).catch(() => null);
      }
    }
    const quote = domainRenewal ? quoteUsageInvoiceTax(domainRenewal.paise / 100, buyer) : quoteInclusivePeriodTax(inclusiveInr, buyer);
    const { data: created, error } = await admin.from('hosting_invoices').insert({
      user_id: sub.user_id,
      subscription_id: sub.id,
      invoice_number: invoiceNumber,
      amount: quote.amountInr,
      tax_amount: quote.taxInr,
      total: quote.totalInr,
      currency: 'INR',
      billing_country: quote.billingCountry,
      tax_profile: quote.taxProfileId,
      buyer_gstin: quote.buyerGstin,
      status: 'pending',
      due_date: sub.current_period_end,
    }).select('id').maybeSingle();
    if (!error && created?.id) {
      opened += 1;
      const { announceInvoiceOpened } = await import('@/lib/billing/lifecycleNotify');
      await announceInvoiceOpened(admin as never, {
        userId: String(sub.user_id),
        invoiceId: String(created.id),
        planName: sub.plan_name ? String(sub.plan_name) : null,
      }).catch(() => undefined);
    }
  }
  return { opened };
}

export async function syncUserSubscriptions(admin: Admin, userId: string) {
  const { data: services } = await admin
    .from('hosting_services')
    .select('id,user_id,org_id,order_id,plan_name,billing_cycle,next_renewal_at,renewal_date')
    .eq('user_id', userId)
    .limit(50);
  for (const service of services || []) {
    const periodEnd = service.next_renewal_at || service.renewal_date;
    if (!periodEnd) continue;
    let amount = 0;
    let cycle = service.billing_cycle || 'monthly';
    let termMonths = 1;
    if (service.order_id) {
      const { data: order } = await admin
        .from('hosting_orders')
        .select('total,billing_cycle,term_months')
        .eq('id', service.order_id)
        .maybeSingle();
      amount = Number(order?.total) || 0;
      cycle = order?.billing_cycle || cycle;
      termMonths = Number(order?.term_months) || 1;
    }
    await ensureHostingSubscription(admin, {
      userId,
      serviceId: service.id,
      orderId: service.order_id,
      orgId: service.org_id,
      planName: service.plan_name || 'VaultHost',
      billingCycle: cycle,
      termMonths,
      amountPaise: Math.round(Number(amount || 0) * 100),
      periodEnd: String(periodEnd),
    }).catch(() => null);
  }
}

export async function setSubscriptionAutoRenew(
  admin: Admin,
  subscriptionId: string,
  autoRenew: boolean,
  userId: string,
) {
  const status = autoRenew ? 'active' : 'cancel_at_period_end';
  const { data, error } = await admin
    .from('hosting_subscriptions')
    .update({ auto_renew: autoRenew, status, updated_at: new Date().toISOString() })
    .eq('id', subscriptionId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error || !data) throw new Error('Could not update renewal');
}
