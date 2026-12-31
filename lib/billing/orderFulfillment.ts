/**
 * @module orderFulfillment
 *
 * Order Fulfilment Engine — ELSxGlobal / VaultHost
 * ===================================================
 *
 * This module is called after a successful Razorpay payment to:
 *   1. Atomically claim the order (prevent double-provisioning)
 *   2. Create a hosting_service provisioning record
 *   3. Create an invoice record
 *   4. Notify the customer via email
 *
 * CONCURRENCY SAFETY — ATOMIC CLAIM
 * ----------------------------------
 * Two code paths can call fulfillOrder() for the same order simultaneously:
 *   - PATH A: Browser -> POST /api/razorpay/verify  (client-initiated)
 *   - PATH B: Razorpay -> POST /api/webhooks/razorpay  (server webhook)
 *
 * Both arrive within milliseconds of each other. We prevent double-provisioning
 * using a PostgreSQL function that atomically transitions the order status:
 *
 *   claim_order_for_fulfillment(order_id):
 *     UPDATE hosting_orders
 *     SET status = 'provisioning', payment_status = 'paid'
 *     WHERE id = p_order_id AND status IN ('pending', 'pending_payment', 'pending_verification', 'processing', 'paid', 'payment_failed', 'payment_cancelled')
 *     RETURNING *
 *
 * If two workers call this simultaneously:
 *   - Worker A: Gets the row back (UPDATE returns 1 row). Proceeds.
 *   - Worker B: Gets NULL (UPDATE returns 0 rows, status is now 'provisioning').
 *               Returns { success: true, message: 'already fulfilled' }.
 *
 * This is equivalent to a "Compare-And-Swap" operation at the DB level.
 * No application-level mutex or distributed lock is needed.
 *
 * FALLBACK STRATEGY
 * -----------------
 * This function tries three paths in order:
 *   1. Supabase PostgREST RPC (preferred — uses service role JWT)
 *   2. Direct PostgreSQL (pgFallback) — when PostgREST is unavailable
 *   3. If both fail: returns { success: false, error: ... }
 *
 * IDEMPOTENCY
 * -----------
 * fulfillOrder() is safe to call multiple times for the same order.
 * If the order is already 'provisioning'/'paid'/'active'/'completed',
 * the function returns { success: true, message: 'already fulfilled' }.
 *
 * ENVIRONMENT REQUIREMENTS
 * ------------------------
 * - SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL (defaults to http://api-gw:8000)
 * - SUPABASE_SERVICE_ROLE_KEY or SERVICE_ROLE_KEY (required — bypasses RLS)
 * - DATABASE_URL (fallback direct PG connection)
 */
import { createClient } from '@/lib/supabase/resilientClient';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import { CORE_HOSTING_PLANS } from '@/lib/data/all-plans';
import {
  pgFindOneByColumn,
  pgInsertRow,
  pgUpdateWhere,
} from '@/lib/db/pgFallback';

export interface FulfillmentResult {
  success: boolean;
  message?: string;
  serviceId?: string;
  invoiceId?: string;
  error?: string;
  /**
   * W1.0: when ENABLE_STRICT_ORDER_CLAIM=true and the atomic claim path is unavailable,
   * fulfillment fails closed. API routes MUST map this to HTTP 503 (not 500 retry-as-success).
   */
  failClosed?: boolean;
}

export interface FulfillOptions {
  /** If true, marks service for manual setup without invoking automated hypervisor adapters */
  manualOnly?: boolean;
}

/** W1.0 — only the exact string "true" enables strict claim (A4-style). Default OFF. */
export const STRICT_ORDER_CLAIM_FLAG = 'ENABLE_STRICT_ORDER_CLAIM';

export function isStrictOrderClaimEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[STRICT_ORDER_CLAIM_FLAG] !== 'false';
}

/**
 * Proven defect (Wave 0 discovery): legacy PG fallback hand-rolls an UPDATE that
 * (a) does not call claim_order_for_fulfillment, and (b) incorrectly accepts status 'paid'.
 * Kept ONLY when ENABLE_STRICT_ORDER_CLAIM is unset/false.
 * Exported for the failing-then-passing characterization test.
 */
export const LEGACY_PG_CLAIM_UPDATE_SQL = `
UPDATE public.hosting_orders
SET status = 'provisioning',
    payment_status = 'paid',
    updated_at = now()
WHERE id::text = $1
  AND lower(status) IN ('pending', 'pending_payment', 'pending_verification', 'processing', 'paid', 'payment_failed', 'payment_cancelled')
RETURNING *
`.trim();

/** Strict PG path — must invoke the real atomic claim RPC (never hand-roll). */
export const STRICT_PG_CLAIM_RPC_SQL = `
SELECT * FROM public.claim_order_for_fulfillment($1::uuid)
`.trim();

async function hasEligibleLocalComputeNode(
  supabaseAdmin: { from: (relation: string) => any },
): Promise<boolean> {
  try {
    const { nodeIsEligibleForAutoFulfill } = await import('@/lib/provisioning/nodeSelect');
    const { data, error } = await supabaseAdmin
      .from('infrastructure_nodes')
      .select('id, provider_type, status');
    if (error || !Array.isArray(data)) return false;
    return data.some((node: { provider_type?: string; status?: string }) =>
      nodeIsEligibleForAutoFulfill(node),
    );
  } catch {
    return false;
  }
}

async function pickAutoProvisionTarget(
  supabaseAdmin: { from: (relation: string) => any },
): Promise<{ adapter: string; nodeId: string | null } | null> {
  try {
    const { pickProvisionNode, canonicalAdapterId } = await import('@/lib/provisioning/nodeSelect');
    const [{ data: nodes }, settings] = await Promise.all([
      supabaseAdmin.from('infrastructure_nodes').select('id, provider_type, status, hostname'),
      supabaseAdmin.from('provisioning_settings').select('default_vps_adapter').eq('id', 1).maybeSingle(),
    ]);
    const picked = pickProvisionNode(
      Array.isArray(nodes) ? nodes : [],
      settings?.data?.default_vps_adapter || process.env.DEFAULT_VPS_ADAPTER || '',
    );
    if (!picked?.provider_type) return null;
    return {
      adapter: canonicalAdapterId(picked.provider_type),
      nodeId: picked.id ? String(picked.id) : null,
    };
  } catch {
    return null;
  }
}

/**
 * Day-1 / launch default: prefer manual fulfillment unless infrastructure nodes exist
 * or FULFILLMENT_MODE=auto is explicitly set.
 */
async function shouldUseManualFulfillment(
  supabaseAdmin: { from: (relation: string) => any },
  forcedManual?: boolean
): Promise<boolean> {
  if (forcedManual) return true;

  const mode = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase();
  if (mode === 'manual') return true;
  if (mode !== 'auto') return true;

  try {
    const {
      isCanonicalNodeStatusAutoFulfillEnabled,
      healthyStatusesForQuery,
    } = await import('@/lib/platform/node-status');

    // Flag OFF (default): byte-identical to pre-Wave-0 — count only status='active'.
    if (!isCanonicalNodeStatusAutoFulfillEnabled()) {
      const { count, error } = await supabaseAdmin
        .from('infrastructure_nodes')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active');
      if (error) {
        console.warn('[fulfillOrder] infra node check failed — defaulting to manual:', error.message);
        return true;
      }
      if (!count || count < 1) {
        const localReady = await hasEligibleLocalComputeNode(supabaseAdmin);
        if (!localReady) {
          console.info('[fulfillOrder] No active infrastructure_nodes — using manual fulfillment');
          return true;
        }
      }
      return false;
    }

    // Flag ON: treat healthy-equivalent aliases consistently (still requires FULFILLMENT_MODE=auto).
    const healthy = healthyStatusesForQuery();
    const { count, error } = await supabaseAdmin
      .from('infrastructure_nodes')
      .select('id', { count: 'exact', head: true })
      .in('status', [...healthy]);
    if (error) {
      console.warn('[fulfillOrder] infra node check failed — defaulting to manual:', error.message);
      return true;
    }
    if (!count || count < 1) {
      console.info(
        `[fulfillOrder] No healthy infrastructure_nodes (${healthy.join('|')}) — using manual fulfillment`
      );
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[fulfillOrder] infra node check exception — defaulting to manual:', err);
    return true;
  }
}

/**
 * Centralized utility to fulfill an order once payment is verified.
 */
export async function fulfillOrder(
  orderId: string,
  paymentMethod: string,
  transactionId: string,
  opts: FulfillOptions = {}
): Promise<FulfillmentResult> {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://api-gw:8000';
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Fulfillment Error: Missing Supabase credentials');
    return { success: false, error: 'Server configuration error' };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
  const manualOnly = await shouldUseManualFulfillment(supabaseAdmin, opts.manualOnly);

  try {
    // ATOMIC CLAIM — accepts pending / pending_payment / pending_verification / processing / paid
    let order: any = null;
    let claimErrorMsg: string | null = null;
    try {
      const { data: claimed, error: claimErr } = await supabaseAdmin
        .rpc('claim_order_for_fulfillment', { p_order_id: orderId });
      if (claimErr) {
        claimErrorMsg = claimErr.message;
        console.warn('[fulfillOrder] RPC claim error:', claimErr.message);
      } else if (claimed && !Array.isArray(claimed) && claimed.id) {
        // PostgREST may surface a SQL NULL composite as `{ id: null, ... }` (truthy).
        // Only a real claimed row (non-null id) is a winner — do not change RPC semantics.
        order = claimed;
      } else if (Array.isArray(claimed) && claimed[0]?.id) {
        order = claimed[0];
      }
    } catch (e: any) {
      claimErrorMsg = e?.message || 'rpc claim failed';
      console.warn('[fulfillOrder] RPC claim exception:', claimErrorMsg);
    }

    // Fallback: direct PG. Strict mode uses claim_order_for_fulfillment only.
    if (!order) {
      const strict = isStrictOrderClaimEnabled();
      const { withPgClient } = await import('@/lib/db/pgFallback');
      let pgPathFailed = false;
      await withPgClient(async (client: any) => {
        await client.query(`
          ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'unpaid';
          ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS transaction_id text;
        `);

        if (strict) {
          const res = await client.query(STRICT_PG_CLAIM_RPC_SQL, [String(orderId)]);
          const row = res.rows?.[0];
          if (row?.id) {
            order = row;
            return;
          }
        } else {
          // LEGACY (flag OFF): hand-rolled UPDATE — proven defect vs claim RPC semantics.
          const res = await client.query(LEGACY_PG_CLAIM_UPDATE_SQL, [String(orderId)]);
          if (res.rowCount > 0) {
            order = res.rows[0];
            return;
          }
        }

        const existing = await client.query(
          `SELECT id, status FROM public.hosting_orders WHERE id::text = $1 LIMIT 1`,
          [String(orderId)]
        );
        if (!existing.rowCount) {
          claimErrorMsg = 'order-missing';
        } else {
          claimErrorMsg = `status:${existing.rows[0].status}`;
        }
      }).catch((e: any) => {
        pgPathFailed = true;
        claimErrorMsg = e?.message || claimErrorMsg;
        console.warn('[fulfillOrder] PG claim fallback failed:', e?.message);
      });

      if (!order && strict && pgPathFailed && !claimErrorMsg?.startsWith('status:')) {
        console.error('[fulfillOrder] STRICT claim path unavailable for', orderId, claimErrorMsg);
        return {
          success: false,
          failClosed: true,
          error: 'Order claim path temporarily unavailable. Retry shortly.',
        };
      }
    }

    if (!order) {
      if (claimErrorMsg && claimErrorMsg.startsWith('status:')) {
        const st = claimErrorMsg.slice(7);
        if (['provisioning', 'paid', 'active', 'completed'].includes(st)) {
          const { data: existingSvc } = await supabaseAdmin
            .from('hosting_services')
            .select('id')
            .eq('order_id', orderId)
            .maybeSingle();
          const { data: existingOrder } = await supabaseAdmin
            .from('hosting_orders')
            .select('*')
            .eq('id', orderId)
            .maybeSingle();
          if (existingSvc?.id) {
            if (existingOrder) {
              const { issueLicenseForPaidOrder } = await import('@/lib/licensing/fulfillPaid');
              const licensed = await issueLicenseForPaidOrder(supabaseAdmin, existingOrder);
              if (!licensed.skipped && !licensed.issued) {
                return {
                  success: false,
                  failClosed: true,
                  error: 'Paid order could not issue the module license. Contact support.',
                  serviceId: existingSvc.id,
                };
              }
            }
            const { data: existingInvoice } = await supabaseAdmin
              .from('hosting_invoices')
              .select('id')
              .eq('order_id', orderId)
              .limit(1)
              .maybeSingle();
            if (!existingInvoice?.id && existingOrder) {
              order = existingOrder;
            } else {
              try {
                const { announcePaidCapture } = await import('@/lib/billing/lifecycleNotify');
                await announcePaidCapture(supabaseAdmin, {
                  userId: existingOrder?.user_id ? String(existingOrder.user_id) : null,
                  email: existingOrder?.user_email ? String(existingOrder.user_email) : null,
                  orderId,
                  invoiceId: existingInvoice?.id ? String(existingInvoice.id) : null,
                  planName: existingOrder?.plan_name ? String(existingOrder.plan_name) : null,
                  amountInr: Number(existingOrder?.total || 0),
                  gateway: String(existingOrder?.payment_method || paymentMethod || 'razorpay'),
                  transactionId: existingOrder?.transaction_id ? String(existingOrder.transaction_id) : transactionId,
                  href: `/portal/service/${existingSvc.id}`,
                  message: `${existingOrder?.plan_name || 'Your plan'} payment is recorded.`,
                });
              } catch {
                /* retry mail/ledger is best-effort after the service already exists */
              }
              return { success: true, message: 'Order already fulfilled', serviceId: existingSvc.id };
            }
          }
          // Incomplete claim: active/completed/provisioning/paid without a service
          // row must retry fulfillment instead of reporting success.
          if (existingOrder) {
            order = existingOrder;
          } else {
            return {
              success: false,
              failClosed: true,
              error: 'Paid order has no service record. Retry fulfillment.',
            };
          }
        } else {
          return {
            success: false,
            error: `Order is ${st} and cannot be approved from this state`,
          };
        }
      } else if (claimErrorMsg === 'order-missing') {
        return { success: false, error: 'Order not found' };
      } else if (isStrictOrderClaimEnabled()) {
        console.error('[fulfillOrder] STRICT claim failed for', orderId, claimErrorMsg);
        return {
          success: false,
          failClosed: true,
          error: 'Order claim path temporarily unavailable. Retry shortly.',
        };
      } else {
        console.error('[fulfillOrder] claim failed for', orderId, claimErrorMsg);
        return { success: false, error: 'Could not claim this order. Retry in a few seconds.' };
      }
    }

    if (!order) {
      return { success: false, error: 'Could not claim this order. Retry in a few seconds.' };
    }

    // Now patch remaining billing columns (payment_method, transaction_id)
    // These are not in the atomic claim — update them separately
    const billingPatch: Record<string, unknown> = {
      payment_method: paymentMethod,
      transaction_id: transactionId,
      updated_at: new Date().toISOString(),
    };
    if (paymentMethod === 'razorpay' && String(transactionId).startsWith('pay_')) {
      billingPatch.razorpay_payment_id = transactionId;
    }
    if (paymentMethod === 'stripe' && String(transactionId).startsWith('pi_')) {
      billingPatch.stripe_payment_intent_id = transactionId;
    }
    const { error: billErr } = await supabaseAdmin
      .from('hosting_orders')
      .update(billingPatch)
      .eq('id', order.id);
    if (billErr) {
      // Non-fatal â€” the claim already succeeded
      console.warn('[fulfillOrder] billing patch warn:', billErr.message);
    }

    // Stamp reseller_id + enqueue durable post-claim jobs (commission ledger, etc.)
    try {
      let notesCfg: Record<string, unknown> = {};
      try {
        if (order.notes) {
          notesCfg = typeof order.notes === 'string' ? JSON.parse(order.notes) : order.notes;
        }
      } catch {
        notesCfg = {};
      }
      const resellerId =
        (order.reseller_id as string | undefined) ||
        (typeof notesCfg.reseller_id === 'string' ? notesCfg.reseller_id : null) ||
        (typeof notesCfg.sold_by_reseller_id === 'string' ? notesCfg.sold_by_reseller_id : null);

      if (resellerId) {
        const { stampOrderResellerId } = await import('@/lib/modules/billing/orders');
        await stampOrderResellerId(supabaseAdmin, order.id, resellerId);
        order.reseller_id = resellerId;
      }

      const { enqueueOrderPostClaim } = await import('@/lib/modules/orchestration/outbox');
      await enqueueOrderPostClaim(supabaseAdmin, order.id, { resellerId: resellerId || null });

      const { processOrchestrationBatch } = await import('@/lib/modules/orchestration/postClaimWorker');
      await processOrchestrationBatch(supabaseAdmin, 3).catch(() => 0);
    } catch (e) {
      console.warn('[fulfillOrder] outbox/commission enqueue warn:', e instanceof Error ? e.message : e);
    }

    const { readRenewalServiceId, extendPaidRenewal } = await import('@/lib/billing/subscriptionLifecycle');
    const renewalServiceId = readRenewalServiceId(order);
    if (renewalServiceId) {
      const { data: sub } = await supabaseAdmin
        .from('hosting_subscriptions')
        .select('id')
        .eq('service_id', renewalServiceId)
        .maybeSingle();
      let settleInvoiceId: string | null = null;
      if (sub?.id) {
        const { data: openInv } = await supabaseAdmin
          .from('hosting_invoices')
          .select('id')
          .eq('subscription_id', sub.id)
          .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        settleInvoiceId = openInv?.id ? String(openInv.id) : null;
      }
      const renewed = await extendPaidRenewal(supabaseAdmin, {
        order,
        serviceId: renewalServiceId,
        paymentMethod,
        transactionId,
        settleInvoiceId,
      });
      if (renewed.success && !['wallet_auto', 'razorpay_payment_link', 'staff_recorded'].includes(paymentMethod)) {
        const { renewPaidDomain } = await import('@/lib/domains/registrarDesk');
        const { domainYearsFromTermMonths } = await import('@/lib/admin/renewalTerm');
        await renewPaidDomain(supabaseAdmin, renewalServiceId, domainYearsFromTermMonths(order.term_months)).catch((err) => {
          console.warn('[fulfillOrder] domain renewal warn:', err instanceof Error ? err.message : err);
        });
      }
      if (renewed.success) {
        const { announcePaidCapture } = await import('@/lib/billing/lifecycleNotify');
        const { restorePaidService } = await import('@/lib/billing/lifecycleNotify');
        await restorePaidService(supabaseAdmin, renewalServiceId);
        await announcePaidCapture(supabaseAdmin, {
          userId: order.user_id ? String(order.user_id) : null,
          email: order.user_email ? String(order.user_email) : null,
          orderId,
          invoiceId: settleInvoiceId,
          serviceId: renewalServiceId,
          planName: order.plan_name ? String(order.plan_name) : null,
          amountInr: Number(order.total || 0),
          gateway: paymentMethod,
          transactionId,
          href: `/portal/service/${renewalServiceId}`,
          title: 'Renewal paid',
          message: `${order.plan_name || 'Your plan'} was renewed.`,
          renewal: true,
        });
      }
      return renewed;
    }

    // 2. Parse Notes for configuration
    let config: Record<string, any> = {};
    try {
      if (order.notes) {
        config = typeof order.notes === 'string' ? JSON.parse(order.notes) : order.notes;
      }
    } catch (e) {
      console.error('Failed to parse order notes:', e);
    }

    // Commit coupon / wallet credits only after atomic claim (winner only)
    if (config.coupon_code && !config.coupon_committed) {
      try {
        const { data: couponRow } = await supabaseAdmin
          .from('hosting_coupons')
          .select('id, current_uses')
          .eq('code', String(config.coupon_code).toUpperCase())
          .maybeSingle();
        if (couponRow?.id) {
          const { commitCouponUse } = await import('@/lib/billing/atomicCommit');
          const committed = await commitCouponUse(supabaseAdmin, String(config.coupon_code));
          if (committed) config.coupon_committed = true;
        }
      } catch (e) {
        console.warn('[fulfillOrder] coupon commit warn:', e);
      }
    }
    if (Number(config.credit_applied) > 0 && !config.credit_committed) {
      if (!order.user_id) {
        return { success: false, failClosed: true, error: 'Wallet debit failed. Contact support.' };
      }
      const deductPaise = Math.round(Number(config.credit_applied) * 100);
      if (deductPaise > 0) {
        const { debitWalletPaise } = await import('@/lib/billing/atomicCommit');
        const debit = await debitWalletPaise(supabaseAdmin, String(order.user_id), deductPaise);
        if (!debit.ok) {
          // Debit failed after atomic claim. Leave the order in provisioning/paid
          // so a later retry can complete fulfillment. Do not mark fulfilled.
          console.warn('[fulfillOrder] wallet debit refused', { orderId: order.id });
          return { success: false, failClosed: true, error: 'Wallet debit failed. Contact support.' };
        }
        const newBalance = debit.balanceAfter;
        await supabaseAdmin.from('credit_ledger').insert({
          user_id: order.user_id,
          amount_paise: -deductPaise,
          balance_after_paise: newBalance,
          type: 'usage_deduction',
          description: `Applied to order ${order.id}`,
          reference_id: order.id,
        });
        config.credit_committed = true;
      }
    }
    if (config.coupon_committed || config.credit_committed) {
      try {
        await supabaseAdmin
          .from('hosting_orders')
          .update({ notes: JSON.stringify(config), updated_at: new Date().toISOString() })
          .eq('id', order.id);
      } catch {
        /* non-fatal */
      }
    }

    // Referral reward — only after atomic claim (winner)
    try {
      const { commitReferralRewardAfterClaim } = await import('@/lib/growth/referrals');
      await commitReferralRewardAfterClaim(
        supabaseAdmin,
        String(order.id),
        Number(order.total || 0)
      );
    } catch (e) {
      console.warn('[fulfillOrder] referral reward warn:', e);
    }

    // Resolve specs from custom configuration or catalog plan (registry SSOT)
    let specsJson: Record<string, any> = {};
    if (config.custom_vcpu || config.custom_ram || config.custom_storage) {
      specsJson = {
        vcpu: Number(config.custom_vcpu || 4),
        ram_gb: Number(config.custom_ram || 8),
        storage_gb: Number(config.custom_storage || 100),
      };
    } else if (order.plan_id && CORE_HOSTING_PLANS[order.plan_id]) {
      const planFeatures = CORE_HOSTING_PLANS[order.plan_id].features || [];
      specsJson = { features: planFeatures };
    }

    // 4. Provision or fetch Service Record
    const { resolveTenantOrgId, ensureHostingSubscription } = await import('@/lib/billing/subscriptionLifecycle');
    const tenantOrgId = await resolveTenantOrgId(supabaseAdmin, String(order.user_id || ''), order.org_id || null).catch(() => order.org_id || null);

    const { addBillingPeriod } = await import('@/lib/billing/subscriptionLifecycle');
    const renewalDate = addBillingPeriod(
      new Date(),
      String(order.billing_cycle || 'monthly'),
      Number(order.term_months) || (order.billing_cycle === 'annual' ? 12 : 1),
    );

    // Check if a service record already exists for this order (idempotency)
    let existingServiceId: string | null = null;
    try {
      const { data: svcCheck } = await supabaseAdmin
        .from('hosting_services')
        .select('id')
        .eq('order_id', order.id)
        .maybeSingle();
      if (svcCheck?.id) existingServiceId = svcCheck.id;
    } catch {}

    let serviceId = existingServiceId;

    const { serviceProductDesk } = await import('@/lib/portal/serviceProductDesk');
    const purchasedDesk = serviceProductDesk({
      plan_id: order.plan_id ? String(order.plan_id) : null,
      plan_name: order.plan_name ? String(order.plan_name) : null,
      tier: order.plan_tier ? String(order.plan_tier) : null,
    });
    const deskReady = !purchasedDesk.usesHostLogin && purchasedDesk.kind !== 'domain';

    if (!serviceId) {
      // Host products stay pending until staff deliver access.
      // Desk products open the matching portal desk after payment.
      const renewalIso = renewalDate.toISOString();
      const autoTarget = !deskReady && !manualOnly ? await pickAutoProvisionTarget(supabaseAdmin) : null;
      const svcPayload = {
        user_id: order.user_id,
        order_id: orderId,
        org_id: tenantOrgId || null,
        reseller_id: (order.reseller_id as string | null) || null,
        plan_id: order.plan_id || null,
        plan_name: order.plan_name,
        tier: order.plan_tier || 'cloud',
        billing_cycle: order.billing_cycle,
        status: deskReady ? 'active' : 'pending_provisioning',
        renewal_date: renewalIso,
        next_renewal_at: renewalIso,
        issued_at: new Date().toISOString(),
        domain: order.domain || null,
        hostname: config.hostname || order.domain || null,
        os_template: purchasedDesk.usesOs ? (config.os_selection || order.os_selection || 'ubuntu-22.04') : null,
        ssh_public_key: purchasedDesk.usesHostLogin ? (config.ssh_public_key || null) : null,
        location: config.server_location || order.server_location || 'pune',
        provisioning_mode: deskReady ? 'manual' : (manualOnly ? 'manual' : 'auto'),
        setup_status: deskReady ? 'ready' : (manualOnly ? 'awaiting_credentials' : 'provisioning'),
        ...(autoTarget?.adapter ? { adapter: autoTarget.adapter } : {}),
        ...(autoTarget?.nodeId ? { node_id: autoTarget.nodeId } : {}),
        specs_json: {
          ...specsJson,
          product_kind: purchasedDesk.kind,
          registry_plan_id: String(config.registry_plan_id || order.plan_id || ''),
          ...(config.one_click_app ? { one_click_app: String(config.one_click_app) } : {}),
          ...(Array.isArray(config.addons) ? { addons: config.addons.map((id: unknown) => String(id)) } : {}),
        },
        ssh_port: purchasedDesk.usesServerConsole ? 22 : null,
        control_panel_url: null,
      };
      const { data: service, error: svcError } = await supabaseAdmin
        .from('hosting_services')
        .insert(svcPayload)
        .select('id')
        .single();

      if (svcError || !service) {
        const pgService = await pgInsertRow('hosting_services', svcPayload).catch(() => null);
        if (pgService?.id) {
          serviceId = pgService.id;
        } else if (svcError) {
          console.error('Service provision DB error:', svcError.message);
        }
      } else {
        serviceId = service.id;
      }
    }

    // 5. Generate Invoice if not already present for this order
    let existingInvoice: any = null;
    try {
      const { data: invData, error: invCheckErr } = await supabaseAdmin
        .from('hosting_invoices')
        .select('id')
        .eq('order_id', orderId)
        .maybeSingle();
      if (!invCheckErr && invData) existingInvoice = invData;
    } catch {}
    if (!existingInvoice) {
      existingInvoice = await pgFindOneByColumn('hosting_invoices', 'order_id', orderId).catch(() => null);
    }

    if (serviceId && order.user_id) {
      await ensureHostingSubscription(supabaseAdmin, {
        userId: String(order.user_id),
        serviceId,
        orderId,
        orgId: tenantOrgId || null,
        planName: String(order.plan_name || 'VaultHost'),
        billingCycle: order.billing_cycle,
        termMonths: Number(order.term_months) || 1,
        amountPaise: Math.round(Number(order.total || 0) * 100),
        periodEnd: renewalDate.toISOString(),
      }).catch((e: { message?: string }) => {
        console.warn('[fulfillOrder] subscription record skipped:', e?.message);
      });
    }

    let invoiceId: string | undefined = existingInvoice?.id;
    if (!existingInvoice) {
      const { allocateInvoiceNumber } = await import('@/lib/billing/invoiceSeries');
      const invoiceNumber = await allocateInvoiceNumber(supabaseAdmin, 'INV');
      const invoicePayload = {
        user_id: order.user_id,
        order_id: orderId,
        invoice_number: invoiceNumber,
        amount: order.subtotal ?? order.total,
        tax_amount: order.tax_amount || 0,
        total: order.total,
        currency: order.currency || 'INR',
        billing_country: order.billing_country || 'IN',
        tax_profile: order.tax_profile || 'IN_B2C',
        buyer_gstin: order.buyer_gstin || null,
        status: 'paid',
        payment_method: paymentMethod,
        transaction_id: transactionId,
        due_date: new Date().toISOString(),
        paid_date: new Date().toISOString(),
        paid_at: new Date().toISOString(),
        issued_at: new Date().toISOString(),
      };
      const { data: createdInvoice, error: invoiceError } = await supabaseAdmin
        .from('hosting_invoices')
        .insert(invoicePayload)
        .select('id')
        .maybeSingle();

      if (invoiceError || !createdInvoice) {
        const pgInvoice = await pgInsertRow('hosting_invoices', invoicePayload).catch(() => null);
        if (pgInvoice?.id) {
          invoiceId = pgInvoice.id;
        } else if (invoiceError) {
          console.error('Failed to create invoice:', invoiceError.message);
        }
      } else {
        invoiceId = createdInvoice.id;
      }
    }
    if (!invoiceId) {
      return {
        success: false,
        failClosed: true,
        error: 'Paid order could not write the invoice. Retry shortly.',
        serviceId: serviceId || undefined,
      };
    }
    if (invoiceId) {
      const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
      await writeTaxRecordForInvoice(supabaseAdmin, String(invoiceId)).catch(() => false);
    }

    // 6. Trigger automated provisioning only when infra is available
    const { checkoutHelperSlug } = await import('@/lib/deploy/one-click');
    const helperSelected = Boolean(checkoutHelperSlug(String(config.one_click_app || '')));
    const { getPlan } = await import('@/lib/platform/plan-registry');
    const domainOrder = getPlan(String(order.plan_id || ''))?.category === 'domains' || String(order.plan_tier || '') === 'domain';
    let domainRegistered = false;
    if (serviceId && domainOrder) {
      const { registerPaidDomain } = await import('@/lib/domains/registrarDesk');
      const registered = await registerPaidDomain(supabaseAdmin, serviceId).catch((err) => ({
        ok: false,
        message: err instanceof Error ? err.message : 'Domain registration failed',
      }));
      domainRegistered = registered.ok;
      if (!registered.ok) {
        console.warn(`[fulfillOrder] domain registration pending for ${serviceId}: ${registered.message}`);
      }
    } else if (serviceId && !deskReady && (!manualOnly || helperSelected)) {
      ProvisioningEngine.provisionService(serviceId).catch((err) => {
        console.error(`Background provisioning failed for service ${serviceId}:`, err);
        // Keep order paid; flip service to manual awaiting credentials so launch is not blocked
        supabaseAdmin
          .from('hosting_services')
          .update({
            provisioning_mode: 'manual',
            setup_status: 'awaiting_credentials',
            status: 'pending_provisioning',
            updated_at: new Date().toISOString(),
          })
          .eq('id', serviceId)
          .then(({ error }) => {
            if (error) console.error('[fulfillOrder] failed to mark service manual after provision error:', error.message);
          });
      });
    }

    console.log(`Order ${orderId} fulfilled via ${paymentMethod} (manualOnly=${manualOnly}).`);

    const userEmail = config?.user_email || order.user_email || null;
    // Mail, ledger, bus, and portal notices share announcePaidCapture (mail outbox failure recorded there).
    const { announcePaidCapture } = await import('@/lib/billing/lifecycleNotify');
    await announcePaidCapture(supabaseAdmin, {
      userId: order.user_id ? String(order.user_id) : null,
      email: userEmail ? String(userEmail) : null,
      orderId,
      invoiceId,
      serviceId,
      planName: order.plan_name ? String(order.plan_name) : null,
      amountInr: Number(order.total || 0),
      gateway: paymentMethod,
      transactionId,
      href: serviceId ? purchasedDesk.serviceHref(serviceId) : '/portal',
      message: deskReady
        ? `${order.plan_name || 'Your plan'} is paid. Open the ${purchasedDesk.label} desk to operate it.`
        : manualOnly
        ? `${order.plan_name || 'Your plan'} is paid. Credentials will appear in the portal when setup is complete.`
        : `${order.plan_name || 'Your plan'} is paid and provisioning has started.`,
    });
    if (userEmail && manualOnly && !domainRegistered && !deskReady) {
      const { emitMailEvent } = await import('@/lib/mail');
      await emitMailEvent('awaiting_credentials', {
        to: String(userEmail),
        orderId,
        planName: order.plan_name,
        manualOnly: true,
      }).catch(() => undefined);
    }
    if (domainRegistered && userEmail && serviceId) {
      const { announceLifecycle } = await import('@/lib/billing/lifecycleNotify');
      await announceLifecycle(supabaseAdmin, {
        userId: order.user_id ? String(order.user_id) : null,
        email: String(userEmail),
        event: 'domain_registered',
        orderId,
        serviceId,
        hostname: order.domain ? String(order.domain) : null,
        planName: order.plan_name ? String(order.plan_name) : null,
        title: 'Domain registered',
        message: `${order.domain || 'Your domain'} is registered.`,
        href: `/portal/service/${serviceId}`,
      });
    }

    // 9. Retainer hour ledger (current calendar month)
    if (order.user_id && order.plan_id) {
      try {
        const { openLedgerForRetainerOrder } = await import('@/lib/billing/retainerHours');
        await openLedgerForRetainerOrder(
          supabaseAdmin,
          {
            user_id: String(order.user_id),
            plan_id: String(order.plan_id),
            id: String(orderId),
          },
          serviceId || null
        );
      } catch (e) {
        console.warn(
          '[fulfillOrder] retainer ledger skipped',
          e instanceof Error ? e.message : e
        );
      }
    }

    // 10. AI services — provision LiteLLM virtual key when proxy is configured
    if (serviceId && order.user_id) {
      try {
        const { getPlan } = await import('@/lib/platform/plan-registry');
        const plan = order.plan_id ? getPlan(String(order.plan_id)) : null;
        const isAi =
          plan?.category === 'ai_services' ||
          String(order.plan_id || '').startsWith('ai-gateway') ||
          String(order.plan_name || '').toLowerCase().includes('ai gateway');
        if (isAi && process.env.LITELLM_BASE_URL && process.env.LITELLM_MASTER_KEY) {
          const { provisionAiCustomerKey } = await import('@/lib/ai/provisionCustomerKey');
          const keyResult = await provisionAiCustomerKey({
            admin: supabaseAdmin,
            userId: String(order.user_id),
            serviceId,
            planId: order.plan_id ? String(order.plan_id) : null,
          });
          if (!keyResult.ok) {
            console.warn('[fulfillOrder] AI virtual key skipped:', keyResult.error);
          }
        }
      } catch (e) {
        console.warn(
          '[fulfillOrder] AI virtual key path skipped',
          e instanceof Error ? e.message : e
        );
      }
    }

    if (!serviceId) {
      return {
        success: false,
        failClosed: true,
        error: 'Paid order could not create a service record. Contact support.',
      };
    }

    try {
      const { issueLicenseForPaidOrder } = await import('@/lib/licensing/fulfillPaid');
      const licensed = await issueLicenseForPaidOrder(supabaseAdmin, order);
      if (!licensed.skipped && !licensed.issued) {
        return {
          success: false,
          failClosed: true,
          error: 'Paid order could not issue the module license. Contact support.',
          serviceId,
          invoiceId,
        };
      }
    } catch (e) {
      console.error('[fulfillOrder] license issue failed', e instanceof Error ? e.message : e);
      const { mapPlanToLicenseSku } = await import('@/lib/licensing/skuMap');
      if (mapPlanToLicenseSku(order.plan_id ? String(order.plan_id) : null)) {
        return {
          success: false,
          failClosed: true,
          error: 'Paid order could not issue the module license. Contact support.',
          serviceId,
          invoiceId,
        };
      }
    }

    return {
      success: true,
      message: deskReady
        ? `Order fulfilled — ${purchasedDesk.label} desk is open`
        : manualOnly
        ? 'Order fulfilled — awaiting manual credential setup'
        : 'Order fulfilled & provisioning started',
      serviceId,
      invoiceId,
    };

  } catch (error: any) {
    console.error(`Fulfillment Error for order ${orderId}:`, error);
    // Never leak raw PG / internal messages to API callers
    return { success: false, error: 'Payment processing failed. Contact support.' };
  }
}

