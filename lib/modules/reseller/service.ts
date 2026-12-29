/**
 * Reseller domain service — UI/API/MCP call this; no cross-module table reads of billing tables.
 * Order DTOs come from lib/modules/billing when needed.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { listLedger, postPayoutLedger, repayCredit, type LedgerEntry } from './ledger';
import { listOrdersForReseller } from '@/lib/modules/billing/orders';
import { listServicesForReseller } from '@/lib/modules/billing/services';
import { getResellerCatalog } from './catalog';
import { listResellerKeys } from './keys';
import { presentResellerCommerce } from './tax-presentation';
import type { ResellerAccount, ResellerConsoleSnapshot } from './types';
import { evaluateLicense } from '@/lib/licensing/evaluate';
import { getLicenseForHolder } from '@/lib/licensing/store';

export type { ResellerAccount, ResellerConsoleSnapshot } from './types';

const RESELLER_SELECT =
  'id, user_id, company_name, margin_percent, credit_limit_paise, credit_used_paise, commission_payable_paise, balance_paise, status, jurisdiction, gst_number, tax_id, settlement_mode, allow_commission_offset, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url, storefront_slug';

async function attachResellerLicense(
  admin: SupabaseClient,
  reseller: ResellerAccount | null
): Promise<ResellerAccount | null> {
  if (!reseller) return null;
  const loaded = await getLicenseForHolder(admin, {
    productId: 'reseller_panel',
    holderType: 'reseller',
    holderId: reseller.id,
  });
  if (!loaded.tableReady) {
    return { ...reseller, license: null };
  }
  const evaluation = evaluateLicense(loaded.license);
  if (!loaded.license) {
    return {
      ...reseller,
      license: {
        allowed: false,
        status: evaluation.status,
        reason: evaluation.reason,
        expires_at: evaluation.expiresAt,
        grace_until: evaluation.graceUntil,
        tier: evaluation.tier,
        features: evaluation.features,
        white_label: {
          enabled: evaluation.whiteLabel.enabled,
          custom_domain: evaluation.whiteLabel.customDomain,
          hide_platform_brand: evaluation.whiteLabel.hidePlatformBrand,
        },
      },
    };
  }
  return {
    ...reseller,
    license: {
      allowed: evaluation.allowed,
      status: evaluation.status,
      reason: evaluation.reason,
      expires_at: evaluation.expiresAt,
      grace_until: evaluation.graceUntil,
      tier: evaluation.tier,
      features: evaluation.features,
      white_label: {
        enabled: evaluation.whiteLabel.enabled,
        custom_domain: evaluation.whiteLabel.customDomain,
        hide_platform_brand: evaluation.whiteLabel.hidePlatformBrand,
      },
    },
  };
}

export async function getResellerByUserId(
  admin: SupabaseClient,
  userId: string
): Promise<ResellerAccount | null> {
  const { data, error } = await admin.from('resellers').select(RESELLER_SELECT).eq('user_id', userId).maybeSingle();
  if (error && /storefront_slug/i.test(error.message || '')) {
    const fallback = RESELLER_SELECT.replace(', storefront_slug', '');
    const retry = await admin.from('resellers').select(fallback).eq('user_id', userId).maybeSingle();
    return attachResellerLicense(admin, (retry.data as ResellerAccount | null) ?? null);
  }
  return attachResellerLicense(admin, (data as ResellerAccount | null) ?? null);
}

export async function getResellerById(
  admin: SupabaseClient,
  resellerId: string
): Promise<ResellerAccount | null> {
  const { data, error } = await admin.from('resellers').select(RESELLER_SELECT).eq('id', resellerId).maybeSingle();
  if (error && /storefront_slug/i.test(error.message || '')) {
    const fallback = RESELLER_SELECT.replace(', storefront_slug', '');
    const retry = await admin.from('resellers').select(fallback).eq('id', resellerId).maybeSingle();
    return attachResellerLicense(admin, (retry.data as ResellerAccount | null) ?? null);
  }
  return attachResellerLicense(admin, (data as ResellerAccount | null) ?? null);
}

export function resellerLicenseBlocks(reseller: ResellerAccount): boolean {
  // Table-absent attach leaves license null (fail-open only before migration).
  // Once the table is ready, missing/expired/suspended/revoked evaluations fail closed.
  if (!reseller.license) return false;
  return reseller.license.allowed !== true;
}

export async function assertActiveReseller(reseller: ResellerAccount | null): Promise<ResellerAccount> {
  if (!reseller) throw new DomainError('not_found', 'No reseller account', 404);
  if (reseller.status !== 'active') throw new DomainError('reseller_inactive', 'Reseller account is not active', 403);
  if (resellerLicenseBlocks(reseller)) {
    throw new DomainError('license_expired', 'Reseller panel license is not active', 403);
  }
  return reseller;
}

export async function assertResellerCustomerCapacity(
  admin: SupabaseClient,
  resellerId: string,
  customerUserId?: string
): Promise<void> {
  if (customerUserId) {
    const { data: existing } = await admin
      .from('reseller_customers')
      .select('id')
      .eq('reseller_id', resellerId)
      .eq('customer_user_id', customerUserId)
      .maybeSingle();
    if (existing) return;
  }
  const reseller = await getResellerById(admin, resellerId);
  const { resellerPanelTier } = await import('@/lib/licensing/tiers');
  const maxCustomers = reseller?.license?.tier
    ? resellerPanelTier(String(reseller.license.tier)).maxCustomers
    : 0;
  if (maxCustomers <= 0) return;
  const { count } = await admin
    .from('reseller_customers')
    .select('id', { count: 'exact', head: true })
    .eq('reseller_id', resellerId);
  if ((count || 0) >= maxCustomers) {
    throw new DomainError('forbidden', 'This reseller license customer cap is reached', 403);
  }
}

export async function linkCustomerByEmail(
  admin: SupabaseClient,
  opts: { resellerId: string; email: string; actorUserId: string }
): Promise<{ customer_user_id: string }> {
  const email = opts.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError('validation', 'A valid customer email is required');
  }

  const { withPgClient } = await import('@/lib/db/pgFallback');
  const customerId = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);

  if (!customerId) throw new DomainError('not_found', 'That email is not a portal user yet', 404);
  if (customerId === opts.actorUserId) {
    throw new DomainError('validation', 'You cannot link your own login as a customer');
  }

  await assertResellerCustomerCapacity(admin, opts.resellerId, customerId);

  const { error } = await admin.from('reseller_customers').upsert(
    { reseller_id: opts.resellerId, customer_user_id: customerId },
    { onConflict: 'reseller_id,customer_user_id' }
  );
  if (error) throw new DomainError('validation', 'Could not link that customer');

  const { dispatchResellerWebhook } = await import('./webhooks');
  void dispatchResellerWebhook(admin, {
    resellerId: opts.resellerId,
    event: 'customer.linked',
    data: { customer_user_id: customerId, email },
  }).catch(() => {});

  return { customer_user_id: customerId };
}

export async function unlinkCustomer(
  admin: SupabaseClient,
  opts: { resellerId: string; customerUserId: string }
): Promise<void> {
  const customerUserId = String(opts.customerUserId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(customerUserId)) {
    throw new DomainError('validation', 'A valid customer id is required');
  }
  const { error } = await admin
    .from('reseller_customers')
    .delete()
    .eq('reseller_id', opts.resellerId)
    .eq('customer_user_id', customerUserId);
  if (error) throw new DomainError('validation', 'Could not unlink that customer');
}

export async function createInvite(
  admin: SupabaseClient,
  opts: { resellerId: string; email: string; ttlHours?: number }
): Promise<{ inviteId: string; expiresAt: string; token: string }> {
  const email = opts.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError('validation', 'A valid invite email is required');
  }
  const token = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + (opts.ttlHours || 72) * 3600_000).toISOString();

  const { data, error } = await admin
    .from('reseller_invites')
    .upsert(
      {
        reseller_id: opts.resellerId,
        email,
        token_hash: tokenHash,
        expires_at: expiresAt,
        accepted_user_id: null,
      },
      { onConflict: 'reseller_id,email' }
    )
    .select('id, expires_at')
    .single();

  if (error || !data) throw new DomainError('validation', 'Could not create invite', 503);
  return { inviteId: data.id, expiresAt: data.expires_at, token };
}

const INVITE_TOKEN_RE = /^[a-f0-9]{48}$/i;

export function hashInviteToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashesMatch(providedHash: string, storedHash: string): boolean {
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(String(storedHash || ''), 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function loadInviteByToken(
  admin: SupabaseClient,
  token: string
): Promise<{
  id: string;
  reseller_id: string;
  email: string;
  token_hash: string;
  expires_at: string;
  accepted_user_id: string | null;
}> {
  const raw = String(token || '').trim();
  if (!INVITE_TOKEN_RE.test(raw)) {
    throw new DomainError('validation', 'A valid invite token is required');
  }
  const tokenHash = hashInviteToken(raw);
  const { data, error } = await admin
    .from('reseller_invites')
    .select('id, reseller_id, email, token_hash, expires_at, accepted_user_id')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (error || !data || !hashesMatch(tokenHash, String(data.token_hash || ''))) {
    throw new DomainError('not_found', 'Invite not found or already replaced', 404);
  }
  return data as {
    id: string;
    reseller_id: string;
    email: string;
    token_hash: string;
    expires_at: string;
    accepted_user_id: string | null;
  };
}

export async function previewInvite(
  admin: SupabaseClient,
  token: string
): Promise<{
  inviteId: string;
  email: string;
  expiresAt: string;
  accepted: boolean;
  expired: boolean;
  companyName: string;
}> {
  const invite = await loadInviteByToken(admin, token);
  const { data: reseller } = await admin
    .from('resellers')
    .select('company_name')
    .eq('id', invite.reseller_id)
    .maybeSingle();
  return {
    inviteId: invite.id,
    email: invite.email,
    expiresAt: invite.expires_at,
    accepted: Boolean(invite.accepted_user_id),
    expired: new Date(invite.expires_at).getTime() < Date.now(),
    companyName: String(reseller?.company_name || 'A VaultHost reseller'),
  };
}

export async function acceptInvite(
  admin: SupabaseClient,
  opts: { token: string; userId: string; userEmail: string }
): Promise<{ customer_user_id: string; reseller_id: string; company_name: string }> {
  const invite = await loadInviteByToken(admin, opts.token);
  const email = String(opts.userEmail || '')
    .trim()
    .toLowerCase();
  if (!email) throw new DomainError('validation', 'Signed-in account email is required');
  if (email !== invite.email) {
    throw new DomainError('forbidden', 'Sign in with the invited email address to accept this invite', 403);
  }
  if (new Date(invite.expires_at).getTime() < Date.now()) {
    throw new DomainError('validation', 'This invite has expired. Ask the reseller to send a new one.');
  }

  const { data: reseller } = await admin
    .from('resellers')
    .select('id, user_id, company_name, status')
    .eq('id', invite.reseller_id)
    .maybeSingle();
  if (!reseller || reseller.status !== 'active') {
    throw new DomainError('reseller_inactive', 'Reseller account is not active', 403);
  }
  if (String(reseller.user_id) === opts.userId) {
    throw new DomainError('validation', 'You cannot accept an invite onto your own reseller login');
  }

  if (invite.accepted_user_id && invite.accepted_user_id !== opts.userId) {
    throw new DomainError('validation', 'This invite was already accepted by another account');
  }

  await assertResellerCustomerCapacity(admin, String(invite.reseller_id), opts.userId);

  const { error: linkErr } = await admin.from('reseller_customers').upsert(
    { reseller_id: invite.reseller_id, customer_user_id: opts.userId },
    { onConflict: 'reseller_id,customer_user_id' }
  );
  if (linkErr) throw new DomainError('validation', 'Could not link the invited customer');

  if (!invite.accepted_user_id) {
    const { error: acceptErr } = await admin
      .from('reseller_invites')
      .update({ accepted_user_id: opts.userId })
      .eq('id', invite.id)
      .is('accepted_user_id', null);
    if (acceptErr) throw new DomainError('validation', 'Could not mark the invite accepted');
  }

  const { dispatchResellerWebhook } = await import('./webhooks');
  void dispatchResellerWebhook(admin, {
    resellerId: invite.reseller_id,
    event: 'customer.linked',
    data: { customer_user_id: opts.userId, email },
  }).catch(() => {});

  return {
    customer_user_id: opts.userId,
    reseller_id: invite.reseller_id,
    company_name: String(reseller.company_name || 'Reseller'),
  };
}

export async function revokeInvite(
  admin: SupabaseClient,
  opts: { resellerId: string; inviteId: string }
): Promise<void> {
  const inviteId = String(opts.inviteId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(inviteId)) {
    throw new DomainError('validation', 'A valid invite id is required');
  }
  const { error } = await admin
    .from('reseller_invites')
    .delete()
    .eq('id', inviteId)
    .eq('reseller_id', opts.resellerId)
    .is('accepted_user_id', null);
  if (error) throw new DomainError('validation', 'Could not revoke that invite');
}

export async function getConsoleSnapshot(
  admin: SupabaseClient,
  reseller: ResellerAccount
): Promise<ResellerConsoleSnapshot & { reseller: ResellerAccount }> {
  const { ensureStorefrontSlug } = await import('./storefront');
  let storefrontSlug = reseller.storefront_slug || null;
  try {
    storefrontSlug = await ensureStorefrontSlug(admin, reseller);
    reseller = { ...reseller, storefront_slug: storefrontSlug };
  } catch {
    storefrontSlug = reseller.storefront_slug || null;
  }
  const { data: links } = await admin
    .from('reseller_customers')
    .select('id, customer_user_id, organization_id, created_at')
    .eq('reseller_id', reseller.id);

  const [orders, services, ledger, apiKeys] = await Promise.all([
    listOrdersForReseller(admin, reseller.id, 50),
    listServicesForReseller(admin, reseller.id, 50),
    listLedger(admin, reseller.id, 40),
    listResellerKeys(admin, reseller.id),
  ]);

  const { data: payouts } = await admin
    .from('reseller_payouts')
    .select(
      'id, amount_paise, gross_paise, tds_paise, gst_paise, net_paid_paise, reseller_invoice_no, bank_utr, status, note, created_at'
    )
    .eq('reseller_id', reseller.id)
    .order('created_at', { ascending: false })
    .limit(20);

  const { data: invites } = await admin
    .from('reseller_invites')
    .select('id, email, expires_at, accepted_user_id, created_at')
    .eq('reseller_id', reseller.id)
    .order('created_at', { ascending: false })
    .limit(20);

  let audit: Array<Record<string, unknown>> = [];
  try {
    const { data: logs } = await admin
      .from('action_gateway_audit_logs')
      .select('id, target_service, action_verb, risk_tier, outcome, created_at, reseller_id')
      .eq('reseller_id', reseller.id)
      .order('created_at', { ascending: false })
      .limit(40);
    audit = logs || [];
  } catch {
    audit = [];
  }

  const customerIds = (links || []).map((l) => String(l.customer_user_id));
  const emailById = new Map<string, string>();
  if (customerIds.length) {
    try {
      const { withPgClient } = await import('@/lib/db/pgFallback');
      const rows = await withPgClient(async (client) => {
        const res = await client.query(
          `SELECT id::text AS id, email FROM auth.users WHERE id = ANY($1::uuid[])`,
          [customerIds]
        );
        return res.rows || [];
      });
      for (const row of rows as Array<{ id: string; email?: string }>) {
        if (row.email) emailById.set(row.id, String(row.email));
      }
    } catch {
      /* emails optional */
    }
  }

  const customers = (links || []).map((l) => ({
    ...l,
    email: emailById.get(String(l.customer_user_id)) || null,
  }));

  const orderRows = orders || [];
  const paidLike = orderRows.filter((o) =>
    ['paid', 'provisioning', 'active', 'completed'].includes(String((o as { status?: string }).status || '').toLowerCase())
  );
  const pendingPay = orderRows.filter((o) =>
    ['pending', 'pending_payment', 'payment_cancelled', 'payment_failed', 'processing'].includes(String((o as { status?: string }).status || '').toLowerCase())
  );
  const attributedRevenuePaise = paidLike.reduce((sum, o) => {
    const total = Number((o as { total?: number }).total || 0);
    // hosting_orders.total is typically INR major units in this codebase
    return sum + Math.round(total * 100);
  }, 0);
  const estimatedCommissionPaise = Math.round(
    (attributedRevenuePaise * Number(reseller.margin_percent || 0)) / 100
  );
  const creditLimit = Number(reseller.credit_limit_paise || 0);
  const creditUsed = Number(reseller.credit_used_paise || 0);

  const { listWebhookEndpoints, listWebhookDeliveries } = await import('./webhooks');
  const [webhookEndpoints, webhookDeliveries] = await Promise.all([
    listWebhookEndpoints(admin, reseller.id).catch(() => []),
    listWebhookDeliveries(admin, reseller.id, 25).catch(() => []),
  ]);

  return {
    reseller,
    customers,
    orders,
    services,
    ledger,
    payouts: payouts || [],
    invites: invites || [],
    apiKeys,
    catalog: getResellerCatalog(Number(reseller.margin_percent || 0)),
    brand: {
      brand_logo_url: reseller.brand_logo_url || null,
      brand_support_email: reseller.brand_support_email || null,
      brand_primary_color: reseller.brand_primary_color || null,
      brand_tagline: reseller.brand_tagline || null,
      brand_website_url: reseller.brand_website_url || null,
    },
    storefront: {
      slug: storefrontSlug,
      href: storefrontSlug ? `/r/${storefrontSlug}/` : null,
      officeHref: '/reseller/',
    },
    site: await (async () => {
      const { loadResellerSite } = await import('./site');
      const { presentResellerDomain } = await import('./domain');
      const loaded = await loadResellerSite(admin, reseller);
      return {
        config: loaded.config,
        domain: presentResellerDomain(loaded),
      };
    })(),
    webhooks: {
      endpoints: webhookEndpoints,
      deliveries: webhookDeliveries,
      events: ['order.created', 'order.paid', 'payout.recorded', 'customer.linked'],
    },
    audit,
    kpis: {
      linkedCustomers: customers.length,
      ordersTotal: orderRows.length,
      ordersPendingPayment: pendingPay.length,
      ordersAttributedPaid: paidLike.length,
      servicesActive: (services || []).filter(
        (s) => String((s as { status?: string }).status || '').toLowerCase() === 'active'
      ).length,
      attributedRevenuePaise,
      estimatedCommissionPaise,
      commissionPayablePaise: Number(reseller.commission_payable_paise || 0),
      creditUtilizationPct: creditLimit > 0 ? Math.round((creditUsed / creditLimit) * 1000) / 10 : 0,
      activeApiKeys: (apiKeys || []).filter((k) => k.is_active).length,
      payoutsRecorded: (payouts || []).length,
    },
    commerce: presentResellerCommerce(reseller),
    connectors: {
      note: 'Industry backends attach via the Universal Connector Registry. VaultAnalytics is first-party; Mixpanel is excluded; RHEL/ISP remain later slots.',
      catalogPath: '/api/platform/connectors',
    },
  };
}

export async function recordStaffPayout(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    grossPaise: number;
    tdsPaise?: number;
    gstPaise?: number;
    resellerInvoiceNo?: string;
    bankUtr?: string;
    note: string;
    recordedBy: string;
  }
): Promise<{ payoutId: string; ledger: LedgerEntry }> {
  const note = opts.note.trim();
  if (note.length < 8) throw new DomainError('validation', 'A payout note of at least 8 characters is required');
  if (!Number.isInteger(opts.grossPaise) || opts.grossPaise <= 0) {
    throw new DomainError('validation', 'gross_paise must be a positive integer');
  }
  const tds = Math.max(0, Math.floor(opts.tdsPaise || 0));
  const gst = Math.max(0, Math.floor(opts.gstPaise || 0));
  const net = opts.grossPaise - tds;

  const { data, error } = await admin
    .from('reseller_payouts')
    .insert({
      reseller_id: opts.resellerId,
      amount_paise: opts.grossPaise,
      gross_paise: opts.grossPaise,
      tds_paise: tds,
      gst_paise: gst,
      net_paid_paise: net,
      reseller_invoice_no: opts.resellerInvoiceNo || null,
      bank_utr: opts.bankUtr || null,
      note,
      recorded_by: opts.recordedBy,
    })
    .select('id')
    .single();

  if (error || !data) throw new DomainError('validation', 'The payout was not recorded', 503);

  const ledger = await postPayoutLedger(admin, {
    resellerId: opts.resellerId,
    payoutId: data.id,
    netPaidPaise: net,
    createdBy: opts.recordedBy,
    note,
  });

  const { dispatchResellerWebhook } = await import('./webhooks');
  void dispatchResellerWebhook(admin, {
    resellerId: opts.resellerId,
    event: 'payout.recorded',
    data: {
      payout_id: data.id,
      gross_paise: opts.grossPaise,
      net_paid_paise: net,
      bank_utr: opts.bankUtr || null,
    },
  }).catch(() => {});

  const { notifyResellerById } = await import('@/lib/partners/notifyPartner');
  void notifyResellerById(
    admin,
    opts.resellerId,
    'payouts',
    'Reseller payout recorded',
    `Staff recorded a payout. Gross ${opts.grossPaise} paise. No bank transfer was sent from this desk.`
  );

  return { payoutId: data.id, ledger };
}

export async function recordStaffRepayment(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    amountPaise: number;
    bankUtr?: string;
    note: string;
    recordedBy: string;
  }
): Promise<{ ledger: LedgerEntry }> {
  const note = opts.note.trim();
  if (note.length < 8) throw new DomainError('validation', 'A repayment note of at least 8 characters is required');
  if (!Number.isInteger(opts.amountPaise) || opts.amountPaise <= 0) {
    throw new DomainError('validation', 'amount_paise must be a positive integer');
  }
  const { data: reseller } = await admin
    .from('resellers')
    .select('id, credit_used_paise')
    .eq('id', opts.resellerId)
    .maybeSingle();
  if (!reseller?.id) throw new DomainError('not_found', 'Reseller not found', 404);
  const used = Math.max(0, Math.round(Number(reseller.credit_used_paise || 0)));
  if (opts.amountPaise > used) {
    throw new DomainError('validation', 'Repayment cannot exceed wholesale credit used');
  }
  const repaymentKey = String(opts.bankUtr || '').trim() || `${opts.resellerId}:${Date.now()}`;
  const ledger = await repayCredit(admin, {
    resellerId: opts.resellerId,
    amountPaise: opts.amountPaise,
    repaymentKey,
    createdBy: opts.recordedBy,
    note,
  });
  return { ledger };
}

export function ledgerToCsv(
  entries: Array<{
    id: string;
    account_type: string;
    entry_type: string;
    amount_paise: number;
    reference_type: string | null;
    reference_id: string | null;
    idempotency_key?: string;
    created_at: string;
  }>
): string {
  const header = 'id,account_type,entry_type,amount_paise,reference_type,reference_id,idempotency_key,created_at';
  const lines = entries.map((e) =>
    [
      e.id,
      e.account_type,
      e.entry_type,
      e.amount_paise,
      e.reference_type || '',
      e.reference_id || '',
      e.idempotency_key || '',
      e.created_at,
    ].join(',')
  );
  return [header, ...lines].join('\n');
}
