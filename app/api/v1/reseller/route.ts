import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServiceClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import {
  assertActiveReseller,
  createInvite,
  getConsoleSnapshot,
  getResellerById,
  linkCustomerByEmail,
} from '@/lib/modules/reseller/service';
import {
  beginIdempotent,
  finishIdempotent,
  requireIdempotencyKey,
} from '@/lib/modules/intelligence/idempotency';
import {
  assertApiKeyScope,
  assertSpendCap,
} from '@/lib/modules/intelligence/handlerRegistry';
import { getLicenseForHolder } from '@/lib/licensing/store';
import { meterLicenseUsage } from '@/lib/licensing/meter';

export const dynamic = 'force-dynamic';

interface ResellerKey {
  apiKeyId: string;
  userId: string;
  resellerId: string;
  scopes: string[];
  maxOrderPaise: number | null;
  dailySpendCapPaise: number | null;
  dailySpendUsedPaise: number;
}

async function authenticateResellerKey(req: NextRequest): Promise<ResellerKey | null> {
  const authHeader = req.headers.get('authorization') || '';
  const apiKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : req.headers.get('x-api-key')?.trim() || '';
  if (!apiKey) return null;

  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  const admin = createServiceClient();
  const { data } = await admin
    .from('api_keys')
    .select(
      'id, user_id, reseller_id, scopes, is_active, key_kind, max_order_paise, daily_spend_cap_paise, daily_spend_used_paise, daily_spend_reset_at'
    )
    .eq('key_hash', keyHash)
    .eq('is_active', true)
    .maybeSingle();

  if (!data?.reseller_id) return null;
  if (data.key_kind && data.key_kind !== 'reseller' && data.key_kind !== 'cloud') {
    // allow reseller or legacy cloud keys that have reseller_id
  }

  let used = Number(data.daily_spend_used_paise || 0);
  const resetAt = data.daily_spend_reset_at ? new Date(data.daily_spend_reset_at).getTime() : 0;
  if (resetAt && resetAt < Date.now()) {
    used = 0;
    await admin
      .from('api_keys')
      .update({
        daily_spend_used_paise: 0,
        daily_spend_reset_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
      })
      .eq('id', data.id);
  }

  return {
    apiKeyId: data.id,
    userId: data.user_id,
    resellerId: data.reseller_id,
    scopes: data.scopes || [],
    maxOrderPaise: data.max_order_paise,
    dailySpendCapPaise: data.daily_spend_cap_paise,
    dailySpendUsedPaise: used,
  };
}

function mapDomain(e: unknown) {
  if (e instanceof DomainError) {
    const p = problemFromDomainError(e);
    return err(p.code.toUpperCase(), p.detail, { status: e.status, details: p });
  }
  return err('INTERNAL', 'Unexpected error', { status: 500 });
}

async function deskGet(req: NextRequest) {
  try {
    const auth = await authenticateResellerKey(req);
    if (!auth) return err('UNAUTHORIZED', 'Invalid reseller API key', { status: 401 });
    assertApiKeyScope(auth.scopes, 'reseller.read');

    const admin = createServiceClient();
    const reseller = await assertActiveReseller(await getResellerById(admin, auth.resellerId));
    const loaded = await getLicenseForHolder(admin, {
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: reseller.id,
    });
    if (loaded.license?.id) {
      await meterLicenseUsage(admin, {
        licenseId: loaded.license.id,
        productId: 'reseller_panel',
        holderId: reseller.id,
        quantity: 1,
        unit: 'api_requests',
      });
    }
    const snap = await getConsoleSnapshot(admin, reseller);
    const { getCollaborationSettings } = await import('@/lib/partners/collaborationSettings');
    const { resellerPanelTier } = await import('@/lib/licensing/tiers');
    const collab = await getCollaborationSettings(admin, reseller.user_id, 'reseller');
    const keysAllowed =
      collab.allow_api_keys !== false &&
      (!loaded.license || resellerPanelTier(String(loaded.license.tier || 'starter')).features.api_keys !== false);
    return ok({
      reseller: {
        id: snap.reseller.id,
        company_name: snap.reseller.company_name,
        margin_percent: snap.reseller.margin_percent,
        commission_payable_paise: snap.reseller.commission_payable_paise,
        credit_limit_paise: snap.reseller.credit_limit_paise,
        credit_used_paise: snap.reseller.credit_used_paise,
        settlement_mode: snap.reseller.settlement_mode,
        status: snap.reseller.status,
      },
      customers: snap.customers,
      orders: snap.orders,
      services: snap.services,
      ledger: snap.ledger,
      payouts: snap.payouts,
      catalog: snap.catalog,
      apiKeys: keysAllowed
        ? (snap.apiKeys || []).map((k) => ({
            id: k.id,
            name: k.name,
            key_prefix: k.key_prefix,
            is_active: k.is_active,
            scopes: k.scopes,
            max_order_paise: k.max_order_paise,
            daily_spend_cap_paise: k.daily_spend_cap_paise,
          }))
        : [],
    });
  } catch (e) {
    return mapDomain(e);
  }
}

async function deskPost(req: NextRequest) {
  try {
    const auth = await authenticateResellerKey(req);
    if (!auth) return err('UNAUTHORIZED', 'Invalid reseller API key', { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const admin = createServiceClient();
    const reseller = await assertActiveReseller(await getResellerById(admin, auth.resellerId));
    const loaded = await getLicenseForHolder(admin, {
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: reseller.id,
    });
    if (loaded.license?.id) {
      await meterLicenseUsage(admin, {
        licenseId: loaded.license.id,
        productId: 'reseller_panel',
        holderId: reseller.id,
        quantity: 1,
        unit: 'api_requests',
      });
    }

    const rawKey = requireIdempotencyKey(req.headers.get('idempotency-key'));
    const begun = await beginIdempotent(admin, {
      scope: `reseller:${auth.resellerId}:${action}`,
      rawKey,
      payload: body,
    });
    if (begun.hit) {
      return NextResponse.json(begun.body, { status: begun.status });
    }

    let responseBody: unknown;
    let status = 200;

    if (action === 'invite') {
      assertApiKeyScope(auth.scopes, 'reseller.customer.invite');
      const { getCollaborationSettings } = await import('@/lib/partners/collaborationSettings');
      const collab = await getCollaborationSettings(admin, reseller.user_id, 'reseller');
      if (collab.allow_customer_invites === false) {
        throw new DomainError('forbidden', 'Customer invites are disabled in partner settings', 403);
      }
      const { resellerPanelTier } = await import('@/lib/licensing/tiers');
      const maxCustomers = loaded.license ? resellerPanelTier(String(loaded.license.tier || 'starter')).maxCustomers : 0;
      if (maxCustomers > 0) {
        const { count } = await admin
          .from('reseller_customers')
          .select('id', { count: 'exact', head: true })
          .eq('reseller_id', reseller.id);
        if ((count || 0) >= maxCustomers) {
          throw new DomainError('forbidden', 'This reseller license customer cap is reached', 403);
        }
      }
      const invite = await createInvite(admin, { resellerId: reseller.id, email: String(body.email || '') });
      const { emitResellerInviteMail, resellerInvitePath } = await import('@/lib/modules/reseller/invite-mail');
      const mail = await emitResellerInviteMail({
        to: String(body.email || '').trim().toLowerCase(),
        token: invite.token,
        companyName: reseller.company_name,
        expiresAt: invite.expiresAt,
      });
      responseBody = {
        success: true,
        data: {
          inviteId: invite.inviteId,
          expiresAt: invite.expiresAt,
          token: invite.token,
          acceptPath: resellerInvitePath(invite.token),
          mailed: mail.mailed,
        },
      };
    } else if (action === 'link_customer') {
      assertApiKeyScope(auth.scopes, 'reseller.customer.invite');
      const linked = await linkCustomerByEmail(admin, {
        resellerId: reseller.id,
        email: String(body.email || ''),
        actorUserId: auth.userId,
      });
      responseBody = { success: true, data: linked };
    } else if (action === 'order_create') {
      assertApiKeyScope(auth.scopes, 'reseller.order.create');
      const { createResellerCustomerOrder } = await import('@/lib/modules/reseller/createOrder');
      // Pre-check spend cap with plan-derived estimate before insert (do not burn cap on failure).
      const { validatePlanForOrder } = await import('@/lib/platform/plan-registry');
      const planId = String(body.plan_id || body.planId || '');
      const cycle = body.billing_cycle === 'annual' || body.billingCycle === 'annual' ? 'annual' : 'monthly';
      const pre = validatePlanForOrder(planId, cycle);
      if (!pre.valid) throw new DomainError('validation', pre.error || 'Invalid plan', 400);
      const { quoteResellerOrderTax } = await import('@/lib/modules/reseller/order-tax');
      const billingCountry = body.billing_country || body.billingCountry;
      const buyerGstin = body.buyer_gstin || body.buyerGstin;
      const taxProfile = body.tax_profile || body.taxProfile;
      const taxQuote = quoteResellerOrderTax({
        planId,
        billingCycle: cycle,
        billingCountry: billingCountry ? String(billingCountry) : undefined,
        buyerGstin: buyerGstin ? String(buyerGstin) : undefined,
        taxProfile: taxProfile ? String(taxProfile) : undefined,
      });
      assertSpendCap({
        maxOrderPaise: auth.maxOrderPaise,
        dailyCapPaise: auth.dailySpendCapPaise,
        dailyUsedPaise: auth.dailySpendUsedPaise,
        orderPaise: taxQuote.totalPaise,
      });

      const created = await createResellerCustomerOrder(admin, {
        resellerId: reseller.id,
        planId,
        billingCycle: cycle,
        customerUserId: body.customer_user_id || body.customerUserId,
        customerEmail: body.customer_email || body.customerEmail,
        domain: body.domain,
        location: body.location || body.server_location,
        os: body.os || body.os_selection,
        billingCountry: billingCountry ? String(billingCountry) : undefined,
        buyerGstin: buyerGstin ? String(buyerGstin) : undefined,
        taxProfile: taxProfile ? String(taxProfile) : undefined,
        useCredit: Boolean(body.use_credit || body.useCredit),
      });

      if (created.totalPaise > 0 && auth.dailySpendCapPaise != null) {
        await admin
          .from('api_keys')
          .update({ daily_spend_used_paise: auth.dailySpendUsedPaise + created.totalPaise })
          .eq('id', auth.apiKeyId);
      }

      responseBody = {
        success: true,
        data: {
          order_id: created.orderId,
          reseller_id: reseller.id,
          plan_id: created.planId,
          plan_name: created.planName,
          billing_cycle: created.billingCycle,
          total_inr: created.totalInr,
          tax_inr: created.taxInr,
          subtotal_inr: created.subtotalInr,
          billing_country: created.billingCountry,
          tax_profile: created.taxProfile,
          amount_paise: created.totalPaise,
          customer_user_id: created.customerUserId,
          customer_email: created.customerEmail,
          status: created.status,
          payment_path: created.paymentPath,
          claimed: created.claimed || false,
          next:
            created.paymentPath === 'wholesale_credit'
              ? 'Credit drawn; order claimed for fulfillment.'
              : 'Customer pays via portal / Razorpay; fulfillment runs after claim_order_for_fulfillment (verify or webhook).',
        },
      };
    } else {
      throw new DomainError('validation', 'Unknown action. Use invite | link_customer | order_create');
    }

    await finishIdempotent(admin, { scope: `reseller:${auth.resellerId}:${action}`, keyHash: begun.keyHash, status, body: responseBody });
    return NextResponse.json(responseBody, { status });
  } catch (e) {
    return mapDomain(e);
  }
}

const handlers = withDeskEvents('portal.catalog', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
