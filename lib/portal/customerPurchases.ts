/** Customer-safe order and invoice columns. Payment ids and internal notes stay off the wire. */

export const CUSTOMER_ORDER_SELECT =
  'id, user_id, user_email, plan_id, plan_name, domain, billing_cycle, status, payment_status, subtotal, discount_amount, tax_amount, total, currency, server_location, billing_country, tax_profile, buyer_gstin, org_id, created_at';

export const CUSTOMER_INVOICE_SELECT =
  'id, invoice_number, user_id, order_id, subscription_id, amount, tax_amount, total, currency, status, created_at, paid_at, paid_date, due_date, payment_method, wallet_applied_paise, pdf_url, billing_country, tax_profile, buyer_gstin, transaction_id';

export const CUSTOMER_SUBSCRIPTION_SELECT =
  'id, user_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew, service_id, org_id, created_at, updated_at';

const SAFE_NOTE_KEYS = ['custom_vcpu', 'custom_ram', 'custom_storage', 'hourly_rate', 'user_email'] as const;

export function customerSafeOrderNotes(raw: unknown): Record<string, unknown> {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  const out: Record<string, unknown> = {};
  for (const key of SAFE_NOTE_KEYS) {
    if (parsed[key] != null && parsed[key] !== '') out[key] = parsed[key];
  }
  return out;
}

export function customerSafeOrder(row: Record<string, unknown> | null | undefined) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id ?? null,
    user_email: row.user_email ?? null,
    plan_id: row.plan_id ?? null,
    plan_name: row.plan_name ?? null,
    domain: row.domain ?? null,
    billing_cycle: row.billing_cycle ?? null,
    status: row.status ?? null,
    payment_status: row.payment_status ?? null,
    subtotal: row.subtotal ?? null,
    discount_amount: row.discount_amount ?? null,
    tax_amount: row.tax_amount ?? null,
    total: row.total ?? null,
    currency: row.currency ?? 'INR',
    server_location: row.server_location ?? null,
    billing_country: row.billing_country ?? null,
    tax_profile: row.tax_profile ?? null,
    buyer_gstin: row.buyer_gstin ?? null,
    org_id: row.org_id ?? null,
    created_at: row.created_at ?? null,
    notes: customerSafeOrderNotes(row.notes),
  };
}

export function customerSafeInvoice(row: Record<string, unknown> | null | undefined) {
  if (!row) return null;
  return {
    id: row.id,
    invoice_number: row.invoice_number ?? null,
    user_id: row.user_id ?? null,
    order_id: row.order_id ?? null,
    subscription_id: row.subscription_id ?? null,
    amount: row.amount ?? null,
    tax_amount: row.tax_amount ?? null,
    total: row.total ?? null,
    currency: row.currency ?? 'INR',
    status: row.status ?? null,
    created_at: row.created_at ?? null,
    paid_at: row.paid_at ?? null,
    paid_date: row.paid_date ?? null,
    due_date: row.due_date ?? null,
    payment_method: row.payment_method ?? null,
    wallet_applied_paise: row.wallet_applied_paise ?? null,
    pdf_url: row.pdf_url ?? null,
    billing_country: row.billing_country ?? null,
    tax_profile: row.tax_profile ?? null,
    buyer_gstin: row.buyer_gstin ?? null,
    transaction_id: row.transaction_id ?? null,
  };
}
