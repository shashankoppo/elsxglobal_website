export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/resilientClient';
import { checkoutSchema } from '@/lib/billing/checkoutSchema';
import { normalizeDomainName } from '@/lib/domains/namesilo';
import {
  calculateCheckoutTotals,
  calculateCustomComputeMonthly,
  normalizeCycle,
  normalizeTermMonths,
} from '@/lib/billing/pricingMath';
import {
  pgListTable,
  pgFindOneByColumn,
  pgInsertRow,
  healPostgrestSchema,
} from '@/lib/db/pgFallback';

export async function POST(req: Request) {
  try {
    const rawBody = await req.json();
    const parseResult = checkoutSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const parsed = parseResult.data;
    const planId = parsed.planId === 'custom' ? 'custom-compute' : parsed.planId;
    const {
      planName,
      planTier,
      billingCycle,
      termMonths,
      termYears,
      domain,
      os,
      one_click_app,
      panel,
      location,
      hostname,
      ssh_public_key,
      coupon_code,
      include_gst: _includeGstIgnored,
      billing_country,
      billing_region,
      tax_profile: requestedTaxProfile,
      buyer_gstin,
      use_credits,
      addons,
      custom_vcpu,
      custom_ram,
      custom_storage,
      org_id: requestedOrgId,
      renewal_service_id: requestedRenewalServiceId,
      domain_transfer_id: requestedTransferId,
      referral_code: requestedReferralCode,
      betaAcknowledged,
      reseller_slug: requestedResellerSlug,
      quote_id: requestedQuoteId,
    } = parseResult.data;

    const { oneClickApp } = await import('@/lib/deploy/one-click');
    if (one_click_app && !oneClickApp(String(one_click_app))) {
      return NextResponse.json({ error: 'Choose an app from the one-click catalog' }, { status: 400 });
    }

    const { consumeRateLimit, clientIpFromHeaders, CHECKOUT_RATE_LIMIT } = await import('@/lib/http/rateLimit');
    const { loadEffectiveAccessRatesFromPg, assertWithinUsageCap } = await import('@/lib/access/rates');

    const { normalizeIdempotencyKey, hashCheckoutBody, lookupCheckoutIdempotency, claimCheckoutIdempotency, storeCheckoutIdempotency, releaseCheckoutIdempotency } =
      await import('@/lib/billing/checkoutIdempotency');
    const idempotencyKey = normalizeIdempotencyKey(req.headers.get('idempotency-key'));
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: 'Idempotency-Key header is required (8–128 characters).' },
        { status: 400 }
      );
    }

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;
    const authHeader = req.headers.get('Authorization');

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json({ error: 'Missing configuration' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: authHeader ? { Authorization: authHeader } : undefined,
      },
    });

    // Verify user from the auth token, not from the request body
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const rates = await loadEffectiveAccessRatesFromPg({
      userId: authUser.id,
      role: typeof authUser.app_metadata?.role === 'string' ? authUser.app_metadata.role : null,
      planId,
    });
    const limited = consumeRateLimit(
      `checkout:${authUser.id}:${clientIpFromHeaders(req.headers)}`,
      { limit: rates.checkoutRpm || CHECKOUT_RATE_LIMIT.limit, windowMs: CHECKOUT_RATE_LIMIT.windowMs }
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many checkout attempts. Retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      );
    }
    const usageCap = await assertWithinUsageCap(authUser.id, 0, { planId });
    if (!usageCap.ok) {
      return NextResponse.json({ error: usageCap.error }, { status: 429 });
    }

    const supabaseDbEarly = supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
      : supabase;
    const idemHit = await lookupCheckoutIdempotency(
      supabaseDbEarly,
      authUser.id,
      idempotencyKey,
      hashCheckoutBody(parseResult.data)
    );
    if (idemHit.kind === 'unavailable') {
      return NextResponse.json(
        { error: 'Checkout idempotency is unavailable. Retry shortly.' },
        { status: 503 }
      );
    }
    if (idemHit.kind === 'conflict') {
      return NextResponse.json(
        { error: 'Idempotency-Key was reused with a different checkout body.' },
        { status: 409 }
      );
    }
    if (idemHit.kind === 'replay') {
      return NextResponse.json(idemHit.response);
    }
    const { newCustomerPurchaseBlock } = await import('@/lib/billing/onboarding');
    const pauseMessage = await newCustomerPurchaseBlock(supabaseDbEarly, authUser.id);
    if (pauseMessage) {
      return NextResponse.json({ error: pauseMessage, code: 'ONBOARDING_PAUSED' }, { status: 403 });
    }

    let resolvedOrgId: string | null = null;
    if (requestedOrgId) {
      try {
        const { assertUserCanUseOrg } = await import('@/lib/orgs');
        resolvedOrgId = await assertUserCanUseOrg(supabaseDbEarly, authUser.id, requestedOrgId);
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Invalid organization for checkout' },
          { status: 403 }
        );
      }
    } else {
      const { resolveTenantOrgId } = await import('@/lib/billing/subscriptionLifecycle');
      resolvedOrgId = await resolveTenantOrgId(supabaseDbEarly, authUser.id);
    }

    let renewalOwnerId: string | null = null;
    if (requestedRenewalServiceId) {
      const { data: renewSvc } = await supabaseDbEarly
        .from('hosting_services')
        .select('id,user_id,org_id')
        .eq('id', requestedRenewalServiceId)
        .maybeSingle();
      renewalOwnerId = renewSvc?.user_id ? String(renewSvc.user_id) : null;
      const { callerMayBillOwner } = await import('@/lib/portal/serviceAccess');
      const ownsService = Boolean(
        renewSvc && (await callerMayBillOwner(supabase, authUser.id, String(renewSvc.user_id || '')))
      );
      let orgMatch = Boolean(renewSvc && resolvedOrgId && renewSvc.org_id === resolvedOrgId);
      if (!orgMatch && renewSvc?.org_id) {
        const { data: member } = await supabaseDbEarly
          .from('organization_members')
          .select('id')
          .eq('org_id', renewSvc.org_id)
          .eq('user_id', authUser.id)
          .eq('status', 'active')
          .in('role', ['owner', 'billing', 'operator'])
          .maybeSingle();
        orgMatch = Boolean(member);
      }
      if (!renewSvc || (!ownsService && !orgMatch)) {
        return NextResponse.json({ error: 'That server is not on this account.' }, { status: 403 });
      }
      const { data: renewSub } = await supabaseDbEarly
        .from('hosting_subscriptions')
        .select('id')
        .eq('service_id', requestedRenewalServiceId)
        .maybeSingle();
      if (renewSub?.id) {
        const { data: openRenewal } = await supabaseDbEarly
          .from('hosting_invoices')
          .select('id')
          .eq('subscription_id', renewSub.id)
          .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
          .limit(1)
          .maybeSingle();
        if (openRenewal?.id) {
          return NextResponse.json(
            {
              error: 'Pay the open renewal invoice for this server. A second checkout would charge the same period again.',
              invoice_id: openRenewal.id,
            },
            { status: 409 },
          );
        }
      }
    }

    const supabaseDb = supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
      : supabase;

    const { listCompanySeatGrants } = await import('@/lib/portal/serviceAccess');
    const billingGrants = (await listCompanySeatGrants(supabase, authUser.id)).filter(
      (row) => row.role === 'billing' || row.role === 'operator'
    );
    let seatOwnerId: string | null = null;
    if (!renewalOwnerId && billingGrants.length === 1) {
      const { count } = await supabase
        .from('hosting_services')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', authUser.id);
      if (!count) seatOwnerId = billingGrants[0].ownerId;
    }
    const orderOwnerId = renewalOwnerId || seatOwnerId || authUser.id;

    // Load active add-ons (with PG fallback)
    let dbAddons: any[] | null = null;
    try {
      const { data: addonsRes, error: addonsErr } = await supabaseDb.from('hosting_addons').select('*').eq('is_active', true);
      if (!addonsErr && addonsRes) dbAddons = addonsRes;
    } catch {}
    if (!dbAddons) {
      dbAddons = (await pgListTable('hosting_addons', 'sort_order', true).catch(() => [])).filter(
        (row: { is_active?: boolean }) => row.is_active !== false,
      );
    }
    const addonMap = new Map(
      (dbAddons || []).map((a: any) => [
        String(a.id),
        Number(a.price_monthly ?? a.price ?? 0),
      ])
    );
    const unknownAddon = (addons || []).find((id: string) => !addonMap.has(String(id)));
    if (unknownAddon) {
      return NextResponse.json({ error: 'One or more selected add-ons are not available.' }, { status: 400 });
    }

    // Resolve authoritative plan base price
    let baseMonthly = 0;
    let resolvedTier = planTier;
    let dbPlanExists = false;
    if (planId === 'custom-compute') {
      const cycleForValidation =
        String(billingCycle || 'monthly').toLowerCase() === 'annual' ||
        String(billingCycle || '').toLowerCase() === 'yearly'
          ? 'annual'
          : 'monthly';
      const { validatePlanForOrder } = await import('@/lib/platform/plan-registry');
      const planCheck = validatePlanForOrder(planId, cycleForValidation);
      if (!planCheck.valid) {
        return NextResponse.json({ error: planCheck.error || 'Plan is not purchasable' }, { status: 400 });
      }
      baseMonthly = calculateCustomComputeMonthly(
        Number(custom_vcpu || 4),
        Number(custom_ram || 8),
        Number(custom_storage || 100)
      );
      resolvedTier = 'cloud';
    } else {
      const cycleForValidation =
        String(billingCycle || 'monthly').toLowerCase() === 'annual' ||
        String(billingCycle || '').toLowerCase() === 'yearly'
          ? 'annual'
          : 'monthly';
      const { validatePlanForOrder, getPlan, isBetaPurchasablePlan } = await import(
        '@/lib/platform/plan-registry'
      );
      const planCheck = validatePlanForOrder(planId, cycleForValidation);
      if (!planCheck.valid) {
        return NextResponse.json(
          {
            error: planCheck.error || 'Plan is not purchasable',
            hint: 'Use IDs from the plan registry only (not marketing drift IDs like vps-1).',
          },
          { status: 400 }
        );
      }
      if (isBetaPurchasablePlan(planId) && betaAcknowledged !== true) {
        return NextResponse.json(
          {
            error:
              'This SKU is beta. Confirm the published control-plane scope on checkout before paying.',
            code: 'BETA_ACK_REQUIRED',
          },
          { status: 400 }
        );
      }

      let planData: any = null;
      try {
        const { data: pData, error: pErr } = await supabaseDb
          .from('hosting_plans')
          .select('id, price_monthly, price_monthly_paise, tier')
          .eq('id', planId)
          .maybeSingle();
        if (!pErr && pData) planData = pData;
      } catch {}
      if (!planData) {
        planData = await pgFindOneByColumn('hosting_plans', 'id', planId).catch(() => null);
      }

      const registryPlan = getPlan(planId);
      if (registryPlan?.category === 'domains' && !requestedRenewalServiceId && !requestedTransferId) {
        const { assertDomainCheckout } = await import('@/lib/domains/registrarDesk');
        const domainGate = await assertDomainCheckout({ planId, domain: domain || '', admin: supabaseDb });
        if (!domainGate.ok) {
          return NextResponse.json({ error: domainGate.error }, { status: domainGate.status });
        }
      }
      if (registryPlan) {
        dbPlanExists = Boolean(planData);
        baseMonthly = registryPlan.price_monthly_paise / 100;
        resolvedTier = registryPlan.tier || resolvedTier;
      } else if (planData && (planData.price_monthly_paise != null || planData.price_monthly != null)) {
        dbPlanExists = true;
        baseMonthly =
          planData.price_monthly_paise != null
            ? Number(planData.price_monthly_paise) / 100
            : Number(planData.price_monthly);
        if (planData.tier) resolvedTier = planData.tier;
      } else {
        return NextResponse.json({ error: `Unknown plan: ${planId}` }, { status: 400 });
      }
    }

    // Validate coupon server-side if supplied (with PG fallback)
    let validCoupon: { id: string; code: string; discount_type: string; discount_value: number; current_uses: number } | null = null;
    if (coupon_code && coupon_code.trim()) {
      const codeUpper = coupon_code.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      let couponRow: any = null;
      try {
        const { data: cData, error: cErr } = await supabaseDb
          .from('hosting_coupons')
          .select('id, code, discount_type, discount_value, max_uses, current_uses, valid_until, is_active')
          .eq('code', codeUpper)
          .eq('is_active', true)
          .maybeSingle();
        if (!cErr && cData) couponRow = cData;
      } catch {}
      if (!couponRow) {
        const pgCoupon = await pgFindOneByColumn('hosting_coupons', 'code', codeUpper).catch(() => null);
        if (pgCoupon?.is_active) couponRow = pgCoupon;
      }

      if (
        couponRow &&
        (!couponRow.valid_until || new Date(couponRow.valid_until).toISOString() >= nowIso) &&
        (!couponRow.max_uses || (couponRow.current_uses || 0) < couponRow.max_uses)
      ) {
        validCoupon = couponRow;
      }
    }

    // Check available wallet credit if user requested credit deduction
    let availableCreditInr = 0;
    if (use_credits) {
      let creditBal: any = null;
      try {
        const { data: cbData, error: cbErr } = await supabaseDb
          .from('credit_balances')
          .select('balance_paise')
          .eq('user_id', orderOwnerId)
          .maybeSingle();
        if (!cbErr && cbData) creditBal = cbData;
      } catch {}
      if (!creditBal) {
        creditBal = await pgFindOneByColumn('credit_balances', 'user_id', orderOwnerId).catch(() => null);
      }
      if (creditBal?.balance_paise && creditBal.balance_paise > 0) {
        availableCreditInr = Math.floor(creditBal.balance_paise / 100);
      }
    }

    const { getPlan: lookupCatalogPlan } = await import('@/lib/platform/plan-registry');
    const catalogPlan = lookupCatalogPlan(planId);
    const isDomainSku = catalogPlan?.category === 'domains' || String(resolvedTier || '').toLowerCase() === 'domain';
    let domainQuote: import('@/lib/domains/pricing').DomainQuote | null = null;
    let checkoutDomain = domain || '';
    if (isDomainSku) {
      const { priceDomainCheckout } = await import('@/lib/domains/pricingStore');
      const priced = await priceDomainCheckout({
        userId: orderOwnerId,
        callerId: authUser.id,
        planId,
        domain: normalizeDomainName(domain || ''),
        years: Number(termYears) || 1,
        renewalServiceId: requestedRenewalServiceId,
        transferId: requestedTransferId,
      });
      if (!priced.ok) return NextResponse.json({ error: priced.error }, { status: priced.status });
      domainQuote = priced.quote;
      checkoutDomain = priced.domain;
    } else if (requestedRenewalServiceId) {
      const { data: target } = await supabaseDb.from('hosting_services').select('plan_id, plan_name, tier').eq('id', requestedRenewalServiceId).maybeSingle();
      const { isDomainService } = await import('@/lib/domains/registrarDesk');
      if (isDomainService(target)) return NextResponse.json({ error: 'This renewal does not match the domain.' }, { status: 400 });
    }
    const domainYears = domainQuote ? domainQuote.years : isDomainSku ? Math.min(10, Math.max(1, Math.trunc(Number(termYears) || 1))) : 1;
    const normalizedCycle = isDomainSku ? 'annual' : normalizeCycle(billingCycle);
    const resolvedTermMonths = isDomainSku ? domainYears * 12 : normalizeTermMonths(normalizedCycle, termMonths);
    const panelMonthly = 0;
    const addonMonthlyTotal = addons.reduce(
      (sum: number, id: string) => sum + (addonMap.get(id) || 0),
      0
    );

    // Block retired free SKUs even if DB still has price 0 from older syncs
    if (baseMonthly <= 0 && !validCoupon && !(use_credits && availableCreditInr > 0)) {
      return NextResponse.json(
        { error: 'This plan is not available for purchase. Choose a paid starter or higher tier.' },
        { status: 400 }
      );
    }

    const { resolveTaxProfile, destinationRegionError } = await import('@/lib/billing/taxProfiles');
    const { chargeCurrencyForCountry } = await import('@/lib/billing/countryTaxRegistry');
    const { convertInrToChargeCurrency } = await import('@/lib/billing/fxConvert');
    const { isSelfServeDeployRegion, getDeployRegion } = await import(
      '@/lib/international/deploy-regions'
    );
    const deployLocation = String(location || 'pune').toLowerCase();
    if (deployLocation && !isSelfServeDeployRegion(deployLocation)) {
      const region = getDeployRegion(deployLocation);
      return NextResponse.json(
        {
          error: region
            ? `${region.label} is ${region.status} — request a quote for non-India regions.`
            : 'Unknown deploy region. Choose an India GA region or contact sales.',
          checkout: '/contact?intent=quote&product=international-region',
        },
        { status: 400 }
      );
    }

    const taxProfile = resolveTaxProfile({
      billingCountry: billing_country,
      billingRegion: billing_region,
      gstin: buyer_gstin,
      taxProfile: requestedTaxProfile,
    });
    if (taxProfile.requiresGstin && !String(buyer_gstin || '').trim()) {
      return NextResponse.json(
        { error: 'GSTIN is required for India B2B tax profile.' },
        { status: 400 }
      );
    }
    if (String(buyer_gstin || '').trim()) {
      const { validateGstin } = await import('@/lib/billing/gstin');
      const gstinCheck = validateGstin(buyer_gstin);
      if (!gstinCheck.ok) {
        return NextResponse.json({ error: gstinCheck.error }, { status: 400 });
      }
    }
    const regionError = destinationRegionError(billing_country, billing_region);
    if (regionError) {
      return NextResponse.json({ error: regionError }, { status: 400 });
    }

    const math = calculateCheckoutTotals({
      baseMonthly,
      panelMonthly,
      addonMonthlyTotal,
      billingCycle: normalizedCycle,
      termMonths: resolvedTermMonths,
      termYears: domainYears,
      domainTermAmount: domainQuote ? domainQuote.totalPaise / 100 : null,
      planTier: resolvedTier,
      coupon: validCoupon,
      availableCreditInr,
      applyWalletCredit: use_credits,
      includeGst: true,
      taxRate: taxProfile.rate,
    });

    if (requestedQuoteId) {
      const { loadLockedQuote } = await import('@/lib/billing/quoteLock');
      const locked = await loadLockedQuote(supabaseDbEarly, String(requestedQuoteId), authUser.id);
      if (!locked.ok) {
        return NextResponse.json({ error: locked.error }, { status: 409 });
      }
      if (locked.quote.planId && locked.quote.planId !== planId) {
        return NextResponse.json({ error: 'Checkout plan does not match the locked quote.' }, { status: 409 });
      }
      const quoteCycle = locked.quote.billingCycle === 'annual' ? 'annual' : 'monthly';
      if (quoteCycle !== (normalizedCycle === 'annual' ? 'annual' : 'monthly') && locked.quote.billingCycle) {
        return NextResponse.json({ error: 'Checkout cycle does not match the locked quote.' }, { status: 409 });
      }
      math.payableTotal = locked.quote.totalPaise / 100;
    }

    const isZeroPayable = math.payableTotal === 0;
    const billingCountryNorm = String(billing_country || 'IN').toUpperCase();
    const chargeCurrency = chargeCurrencyForCountry(billingCountryNorm);
    let chargeQuote;
    try {
      if (chargeCurrency !== 'INR' && math.payableTotal > 0) {
        const { inrPerUnitForCharge } = await import('@/lib/billing/fxLive');
        const live = await inrPerUnitForCharge(chargeCurrency);
        chargeQuote = convertInrToChargeCurrency(math.payableTotal, chargeCurrency, {
          inrPerUnit: live.rate,
          asOf: live.asOf,
          status: live.status === 'identity' ? 'live' : live.status,
        });
      } else {
        chargeQuote = convertInrToChargeCurrency(math.payableTotal, chargeCurrency);
      }
    } catch (fxErr) {
      console.error('[checkout/create] fresh FX unavailable', fxErr instanceof Error ? fxErr.message : fxErr);
      return NextResponse.json(
        { error: 'A fresh exchange rate is required for this currency. Retry shortly.' },
        { status: 503 }
      );
    }

    let attributedResellerId: string | null = null;
    const resellerSlug = String(requestedResellerSlug || '').trim().toLowerCase();
    if (resellerSlug) {
      const { attributeCheckoutToReseller } = await import('@/lib/modules/reseller/storefront');
      const attributed = await attributeCheckoutToReseller({
        resellerSlug,
        buyerUserId: authUser.id,
      });
      attributedResellerId = attributed?.resellerId || null;
    }

    const orderPayload = {
      plan_id: dbPlanExists ? planId : null,
      plan_name: planName,
      plan_tier: resolvedTier,
      billing_cycle: normalizedCycle,
      term_months: resolvedTermMonths,
      subtotal: math.subtotalBeforeCoupon,
      discount_amount: math.couponDiscount + math.creditApplied,
      tax_amount: math.taxAmount,
      total: math.payableTotal,
      currency: 'INR',
      billing_country: billingCountryNorm,
      billing_region: String(billing_region || '').trim().toUpperCase() || null,
      tax_profile: taxProfile.id,
      charge_currency: chargeQuote.chargeCurrency,
      charge_amount_minor: chargeQuote.chargeAmountMinor,
      buyer_gstin: String(buyer_gstin || '').trim() || null,
      place_of_supply: billingCountryNorm === 'IN' ? 'IN' : billingCountryNorm,
      domain: checkoutDomain ? normalizeDomainName(checkoutDomain) || null : null,
      os_selection: os || 'ubuntu-22.04',
      panel_selection: panel || 'none',
      server_location: deployLocation || 'pune',
      user_email: authUser.email,
      notes: JSON.stringify({
        os_selection: os || 'ubuntu-22.04',
        panel_selection: panel || 'none',
        server_location: deployLocation || 'pune',
        addons,
        user_email: authUser.email,
        hostname: hostname || null,
        ssh_public_key: ssh_public_key || null,
        one_click_app: one_click_app || null,
        custom_vcpu: planId === 'custom-compute' ? Number(custom_vcpu || 4) : undefined,
        custom_ram: planId === 'custom-compute' ? Number(custom_ram || 8) : undefined,
        custom_storage: planId === 'custom-compute' ? Number(custom_storage || 100) : undefined,
        coupon_code: validCoupon?.code || null,
        renewal_service_id: requestedRenewalServiceId || null,
        coupon_discount: math.couponDiscount,
        credit_applied: math.creditApplied,
        hourly_rate: math.hourlyRate,
        term_months: resolvedTermMonths,
        term_years: isDomainSku ? domainYears : null,
        domain_operation: domainQuote?.kind || null,
        domain_transfer_id: domainQuote?.kind === 'transfer' ? requestedTransferId : null,
        domain_quote: domainQuote,
        billing_mode: normalizedCycle === 'pay_as_you_go' ? 'hourly_metered' : 'commitment',
        tax_profile: taxProfile.id,
        tax_rate: taxProfile.rate,
        billing_country: billingCountryNorm,
        billing_region: String(billing_region || '').trim().toUpperCase() || null,
        settlement_currency: 'INR',
        charge_currency: chargeQuote.chargeCurrency,
        charge_amount_minor: chargeQuote.chargeAmountMinor,
        fx_as_of: chargeQuote.asOf,
        fx_status: chargeQuote.status,
        referral_code: String(requestedReferralCode || '').trim() || null,
        sold_by_reseller_id: attributedResellerId,
        reseller_slug: resellerSlug || null,
        registry_plan_id: planId,
      }),
      status: 'pending_payment',
      issued_at: new Date().toISOString(),
      user_id: orderOwnerId,
      org_id: resolvedOrgId,
      renewal_service_id: requestedRenewalServiceId || null,
      referral_code: String(requestedReferralCode || '').trim().toUpperCase() || null,
      reseller_id: attributedResellerId,
    };

    const claimed = await claimCheckoutIdempotency(
      supabaseDb,
      authUser.id,
      idempotencyKey,
      hashCheckoutBody(parseResult.data)
    );
    if (claimed.kind === 'unavailable') {
      return NextResponse.json(
        { error: 'Checkout idempotency is unavailable. Retry shortly.' },
        { status: 503 }
      );
    }
    if (claimed.kind === 'conflict') {
      return NextResponse.json(
        { error: 'Idempotency-Key was reused with a different checkout body.' },
        { status: 409 }
      );
    }
    if (claimed.kind === 'replay') {
      return NextResponse.json(claimed.response);
    }

    let data: any = null;
    let insertErrorMsg: string | null = null;

    const tryInsert = async (payload: Record<string, unknown>) => {
      const res = await supabaseDb
        .from('hosting_orders')
        .insert(payload)
        .select('id, total, subtotal, discount_amount, tax_amount')
        .single();
      if (!res.error && res.data) return res.data;
      const msg = res.error?.message || 'Order insert failed';
      insertErrorMsg = msg;
      // Older DBs may lack term_months — retry without the column
      if (/term_months|renewal_service_id|referral_code|reseller_id|billing_region|charge_currency|charge_amount_minor/i.test(msg)) {
        const rest = { ...payload };
        if (/term_months/i.test(msg)) delete rest.term_months;
        if (/renewal_service_id/i.test(msg)) delete rest.renewal_service_id;
        if (/referral_code/i.test(msg)) delete rest.referral_code;
        if (/reseller_id/i.test(msg)) delete rest.reseller_id;
        if (/billing_region/i.test(msg)) delete rest.billing_region;
        if (/charge_currency|charge_amount_minor/i.test(msg)) {
          insertErrorMsg = 'Charge currency columns are required. Apply the latest migration.';
          return null;
        }
        const retry = await supabaseDb
          .from('hosting_orders')
          .insert(rest)
          .select('id, total, subtotal, discount_amount, tax_amount')
          .single();
        if (!retry.error && retry.data) return retry.data;
        insertErrorMsg = retry.error?.message || insertErrorMsg;
      }
      return null;
    };

    try {
      data = await tryInsert(orderPayload as Record<string, unknown>);
    } catch (e: any) {
      insertErrorMsg = e?.message || 'Order insert failed';
    }

    if (!data) {
      try {
        data = await pgInsertRow('hosting_orders', orderPayload);
        healPostgrestSchema().catch(() => {});
      } catch (pgErr: any) {
        const pgMsg = String(pgErr?.message || '');
        if (/term_months/i.test(pgMsg)) {
          try {
            const { term_months: _omit, ...rest } = orderPayload as Record<string, unknown>;
            data = await pgInsertRow('hosting_orders', rest);
          } catch {
            /* fall through */
          }
        }
        if (!data) {
          console.error('[checkout/create] insert failed', insertErrorMsg || pgMsg);
          await releaseCheckoutIdempotency(supabaseDb, authUser.id, idempotencyKey);
          return NextResponse.json(
            { error: 'Unable to create order. Please try again or contact support.' },
            { status: 400 }
          );
        }
      }
    }

    if (!data) {
      console.error('[checkout/create] insert failed', insertErrorMsg);
      await releaseCheckoutIdempotency(supabaseDb, authUser.id, idempotencyKey);
      return NextResponse.json(
        { error: 'Unable to create order. Please try again or contact support.' },
        { status: 400 }
      );
    }

    if (data.id && Array.isArray(addons) && addons.length) {
      const addonRows = addons
        .map((addonId: string) => {
          const row = (dbAddons || []).find((item: { id?: string }) => String(item.id) === String(addonId));
          if (!row) return null;
          return {
            order_id: data.id,
            addon_id: String(addonId),
            addon_name: String(row.name || addonId),
            price: Number(row.price_monthly ?? row.price ?? 0),
            billing_cycle: String(normalizedCycle || billingCycle || 'monthly'),
          };
        })
        .filter((row): row is NonNullable<typeof row> => Boolean(row));
      if (addonRows.length) {
        const { error: addonInsertError } = await supabaseDb.from('hosting_order_addons').insert(addonRows);
        if (addonInsertError) {
          console.warn('[checkout/create] hosting_order_addons insert warn', addonInsertError.message);
        }
      }
    }

    // Coupon uses + wallet credits are committed inside fulfillOrder AFTER atomic claim
    // so abandoned checkouts cannot burn coupons/credits.

    const refCode = String(requestedReferralCode || '').trim();
    if (refCode && data.id) {
      try {
        const { attributeReferralOnCheckout } = await import('@/lib/growth/referrals');
        await attributeReferralOnCheckout(supabaseDb, {
          referralCode: refCode,
          refereeUserId: authUser.id,
          orderId: String(data.id),
        });
      } catch (e) {
        console.warn('[checkout/create] referral attribute warn', e);
      }
    }

    // ₹0 payable (100% coupon or wallet) → fulfill immediately via orchestration plane
    let fulfilledImmediately = false;
    if (isZeroPayable) {
      const { fulfillOrder } = await import('@/lib/orchestration');
      const fulfilled = await fulfillOrder(
        data.id,
        math.creditApplied > 0 ? 'wallet_credits' : 'coupon',
        `zero-payable-${Date.now()}`
      );
      if (!fulfilled.success) {
        return NextResponse.json(
          {
            error: fulfilled.failClosed
              ? 'Order created but fulfillment is temporarily unavailable. Retry shortly.'
              : 'Order created but fulfillment did not complete. Contact support with the order id.',
            id: data.id,
            fulfilledImmediately: false,
          },
          { status: fulfilled.failClosed ? 503 : 500 }
        );
      }
      fulfilledImmediately = true;
    }

    if (authUser.email && data.id && !fulfilledImmediately) {
      const { emitMailEvent } = await import('@/lib/mail');
      void emitMailEvent('order_placed', {
        to: authUser.email,
        orderId: String(data.id),
        planName: String(data.plan_name || 'VaultHost plan'),
        email: authUser.email,
      });
    }

    const responseBody = {
      id: data.id,
      total: data.total,
      subtotal: data.subtotal,
      discount_amount: data.discount_amount,
      tax_amount: data.tax_amount,
      fulfilledImmediately,
    };
    try {
      await storeCheckoutIdempotency(supabaseDb, {
        userId: authUser.id,
        key: idempotencyKey,
        requestHash: hashCheckoutBody(parseResult.data),
        orderId: String(data.id),
        response: responseBody,
      });
    } catch (idemErr) {
      console.error('[checkout/create] idempotency store failed', idemErr);
      return NextResponse.json(
        { error: 'Order was created but retry protection could not be saved. Contact support with the order id.', id: data.id },
        { status: 503 }
      );
    }

    if (requestedQuoteId) {
      await supabaseDb
        .from('sales_quotes')
        .update({ status: 'converted' })
        .eq('id', String(requestedQuoteId))
        .in('status', ['sent', 'accepted']);
    }

    return NextResponse.json(responseBody);
  } catch (error: any) {
    console.error('[checkout/create]', error?.message || error);
    return NextResponse.json({ error: 'Checkout failed. Contact support.' }, { status: 500 });
  }
}
