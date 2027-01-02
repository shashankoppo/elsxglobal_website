'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { QRPaymentCanvas } from '@/components/hosting/qr-payment-canvas';
import {
  Check, Loader2, CreditCard, QrCode, Building2, ShieldCheck, ArrowRight,
  AlertCircle, Sparkles, Globe, Lock, Clock, Tag, ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import { CLOUD_PRICING, DOMAIN_PRICING } from '@/lib/data/cloud-pricing';
import { resolvePlan } from '@/lib/data/all-plans';
import { buildPriceBook, quoteDomain, termRange, type DomainOperationKind, type DomainPriceBook, type DomainQuote } from '@/lib/domains/pricing';
import { remainingYears } from '@/lib/domains/portfolio';
import { formatPaise } from '@/lib/i18n/format';
import {
  calculateCheckoutTotals,
  calculateCustomComputeMonthly,
  CYCLE_CONFIG as cycleConfig,
  MONTHLY_TERM_OPTIONS,
  normalizeCycle,
  type CanonicalBillingCycle as BillingCycle,
  type MonthlyTermMonths,
} from '@/lib/billing/pricingMath';
import { presentCheckoutTax } from '@/lib/billing/checkoutTaxPresentation';
import { APP_CATALOG } from '@/lib/deploy/app-catalog';
import { CA_PROVINCE_OPTIONS, US_STATE_OPTIONS } from '@/lib/billing/countryTaxRegistry';
import { convertInrToChargeCurrency } from '@/lib/billing/fxConvert';
import { ISO_BILLING_COUNTRIES } from '@/lib/billing/isoBillingCountries';
import { CONTACT } from '@/lib/contact';
import { PublicTrustBadges } from '@/components/site/PublicTrustBadges';
import { getPlan, isBetaPurchasablePlan, planToLegacyShape } from '@/lib/platform/plan-registry';
import { normalizePlanFeatures } from '@/lib/billing/planFeatures';
import { PROOF_ACCEPT, reportPaymentAttempt, uploadPaymentProof } from '@/lib/billing/paymentClient';

interface Plan {
  id: string;
  name: string;
  tier: string;
  price_monthly: number;
  price_annual: number;
  features: string[];
  short_description: string;
}

export function CheckoutClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planId = searchParams.get('plan') || '';

  const checkoutIdempotencyKey = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `chk_${Date.now()}_${Math.random().toString(16).slice(2)}`
  );
  const [plan, setPlan] = useState<Plan | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [termMonths, setTermMonths] = useState<MonthlyTermMonths>(1);
  const [termYears, setTermYears] = useState(1);
  const [loading, setLoading] = useState(true);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [domain, setDomain] = useState('');
  const [addons, setAddons] = useState<string[]>([]);
  const [os, setOs] = useState('ubuntu-22.04');
  const [oneClickApp, setOneClickApp] = useState('');
  const [appQuery, setAppQuery] = useState('');
  const catalogApps = APP_CATALOG;
  const [panel, setPanel] = useState('none');
  const [location, setLocation] = useState('pune');
  const [billingCountry, setBillingCountry] = useState('IN');
  const [billingRegion, setBillingRegion] = useState('');
  const [buyerGstin, setBuyerGstin] = useState('');

  const osOptions = [
    { id: 'ubuntu-22.04', label: 'Ubuntu 22.04 LTS', desc: 'Recommended for most apps' },
    { id: 'ubuntu-24.04', label: 'Ubuntu 24.04 LTS', desc: 'Latest LTS release' },
    { id: 'debian-12', label: 'Debian 12 (Bookworm)', desc: 'Stable and lightweight' },
    { id: 'almalinux-9', label: 'AlmaLinux 9', desc: 'RHEL-compatible Linux' },
    { id: 'windows-2022', label: 'Windows Server 2022', desc: 'For .NET and MS-SQL apps' },
  ];

  const panelOptions = [
    { id: 'none', label: 'No Panel (Raw Server)', desc: 'Full root SSH access after credentials are delivered' },
    { id: 'staff', label: 'Staff-assigned panel', desc: 'Panel is recorded at fulfillment. No extra checkout fee.' },
  ];

  // Self-serve deploy = India GA only. International regions → /contact quote.
  const locationOptions = [
    { id: 'pune', label: 'Pune, India', desc: 'Primary engineering region (GA)' },
    { id: 'delhi', label: 'Delhi NCR, India', desc: 'North India (GA)' },
    { id: 'mumbai', label: 'Mumbai, India', desc: 'West India (GA)' },
  ];
  const billingCountryOptions = ISO_BILLING_COUNTRIES;
  const [paymentSettings, setPaymentSettings] = useState<any>(null);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [methodsError, setMethodsError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'stripe' | 'upi_manual' | 'bank_transfer' | null>(null);
  const [proofUrl, setProofUrl] = useState<string>('');
  const [orderTotal, setOrderTotal] = useState<number | null>(null);
  const [preparingOrder, setPreparingOrder] = useState(false);
  const [bankUploading, setBankUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [purchasesPaused, setPurchasesPaused] = useState(false);
  const [betaAcknowledged, setBetaAcknowledged] = useState(false);
  const planIsBeta = Boolean(planId && isBetaPurchasablePlan(planId));
  const isCustomCompute = planId === 'custom' || planId === 'custom-compute';
  const registryPlan = planId && !isCustomCompute ? getPlan(planId) : undefined;
  const computeCategories = new Set([
    'shared_hosting',
    'vps',
    'cloud_vps',
    'wordpress',
    'dedicated',
    'reseller',
    'email_hosting',
  ]);
  const needsServerConfig =
    isCustomCompute || !registryPlan || computeCategories.has(registryPlan.category);
  const [user, setUser] = useState<any>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [paidByRazorpay, setPaidByRazorpay] = useState(false);
  const [fulfilledImmediately, setFulfilledImmediately] = useState(false);
  const [razorpayLoading, setRazorpayLoading] = useState(false);
  const [dbAddons, setDbAddons] = useState<any[]>([]);
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount_type: string; discount_value: number } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [hostname, setHostname] = useState('');
  const [sshPublicKey, setSshPublicKey] = useState('');
  // Books stay INR. Tax and charge currency follow the buyer billing country.
  const includeGst = true;
  const taxPresentation = presentCheckoutTax({
    billingCountry,
    billingRegion,
    buyerGstin,
  });
  const [useCredits, setUseCredits] = useState(false);
  const [walletBalanceInr, setWalletBalanceInr] = useState(0);

  useEffect(() => {
    fetch('/api/checkout/availability', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data && data.open === false) {
          setPurchasesPaused(true);
          setError(data.message || 'We are not onboarding new customers for a while. Please try again later.');
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const supabase = createClient();

        // Parse billing cycle from query params cleanly via pricingMath
        const rawBilling = searchParams.get('billing');
        if (rawBilling) {
          setBillingCycle(normalizeCycle(rawBilling));
        }
        const rawYears = Number(searchParams.get('years') || 1);
        if (Number.isFinite(rawYears)) setTermYears(Math.min(10, Math.max(1, Math.trunc(rawYears))));
        const rawDomain = String(searchParams.get('domain') || '').trim();
        if (rawDomain) setDomain(rawDomain);

        if (planId === 'custom' || planId === 'custom-compute') {
          const vcpu = Number(searchParams.get('vcpu') || 4);
          const ram = Number(searchParams.get('ram') || 8);
          const storage = Number(searchParams.get('storage') || 100);
          const customPrice = calculateCustomComputeMonthly(vcpu, ram, storage);

          setPlan({
            id: 'custom-compute',
            name: `Custom Cloud Compute`,
            tier: 'cloud',
            price_monthly: customPrice,
            price_annual: Math.round(customPrice * 12 * 0.833),
            features: [`${vcpu} vCPUs`, `${ram}GB RAM`, `${storage}GB NVMe Storage`, `Capacity confirmed at fulfillment`],
            short_description: 'Custom configured cloud instance with transparent INR pricing',
          });
        } else if (!planId) {
          setPlan(null);
        } else {
          const registryPlanRow = getPlan(planId);
          if (registryPlanRow) {
            const legacy = planToLegacyShape(registryPlanRow);
            setPlan({ ...legacy, features: normalizePlanFeatures(legacy.features) });
          } else {
            try {
              const planRes = await Promise.race([
                supabase.from('hosting_plans').select('*').eq('id', planId).maybeSingle(),
                new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 4000)),
              ]);
              if (planRes?.data) {
                const row = planRes.data as Plan;
                setPlan({
                  ...row,
                  features: normalizePlanFeatures(row.features),
                  price_monthly: Number(row.price_monthly) || 0,
                  price_annual: Number(row.price_annual) || 0,
                });
              } else {
                try {
                  const fallback = resolvePlan(planId, searchParams);
                  setPlan({ ...fallback, features: normalizePlanFeatures(fallback.features) });
                } catch {
                  setPlan(null);
                }
              }
            } catch {
              try {
                const fallback = resolvePlan(planId, searchParams);
                setPlan({ ...fallback, features: normalizePlanFeatures(fallback.features) });
              } catch {
                setPlan(null);
              }
            }
          }
        }

        const [psRes, sessionRes, addonsRes] = await Promise.allSettled([
          fetch('/api/payments/methods', { cache: 'no-store' }).then(async (r) => {
            if (!r.ok) throw new Error('methods_http_' + r.status);
            return r.json();
          }),
          supabase.auth.getSession(),
          supabase.from('hosting_addons').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
        ]);

        let methods = psRes.status === 'fulfilled' ? psRes.value : null;
        // Fallback: direct public view if API unavailable (local/offline)
        if (!methods) {
          try {
            const { data } = await supabase.from('public_payment_settings').select('*').maybeSingle();
            if (data) {
              methods = {
                ...data,
                razorpay_enabled: Boolean(data.razorpay_enabled),
                upi_enabled: Boolean(data.upi_enabled && data.upi_id),
                bank_transfer_enabled: Boolean(data.bank_transfer_enabled),
                has_any_method: Boolean(
                  data.razorpay_enabled || data.stripe_enabled || (data.upi_enabled && data.upi_id) || data.bank_transfer_enabled
                ),
              };
            }
          } catch {
            /* empty */
          }
        }

        if (methods) {
          setPaymentSettings(methods);
          setMethodsError(null);
          // Auto-select best available method so Pay is not stuck disabled
          if (methods.razorpay_enabled) setPaymentMethod('razorpay');
          else if (methods.stripe_enabled) setPaymentMethod('stripe');
          else if (methods.upi_enabled) setPaymentMethod('upi_manual');
          else if (methods.bank_transfer_enabled) setPaymentMethod('bank_transfer');
          else setPaymentMethod(null);
        } else {
          setMethodsError('Could not load payment methods. Retry or contact support.');
        }
        setMethodsLoading(false);

        const authUser =
          sessionRes.status === 'fulfilled' ? sessionRes.value?.data?.session?.user || null : null;
        setUser(authUser);

        if (authUser) {
          try {
            const profileRes = await fetch('/api/portal/profile', { cache: 'no-store' });
            if (profileRes.ok) {
              const profileJson = await profileRes.json().catch(() => ({}));
              const savedGstin = String(profileJson?.data?.profile?.gstin || profileJson?.profile?.gstin || '').trim();
              if (savedGstin) setBuyerGstin(savedGstin);
            }
          } catch {}
          try {
            const { data: grants } = await supabase
              .from('iam_bindings')
              .select('entity_id, role, status')
              .eq('user_id', authUser.id)
              .eq('entity_type', 'customer');
            const billingOwners = (grants || [])
              .filter((row: { role?: string; status?: string }) => {
                const role = String(row.role || '').toLowerCase();
                const status = String(row.status || 'active').toLowerCase();
                return status === 'active' && (role === 'billing' || role === 'operator');
              })
              .map((row: { entity_id?: string }) => String(row.entity_id || ''))
              .filter(Boolean);
            const walletOwner = billingOwners.length === 1 ? billingOwners[0] : authUser.id;
            const { data: cb } = await supabase
              .from('credit_balances')
              .select('balance_paise')
              .eq('user_id', walletOwner)
              .maybeSingle();
            if (cb?.balance_paise && cb.balance_paise > 0) {
              setWalletBalanceInr(Math.floor(cb.balance_paise / 100));
            }
          } catch {}
        }

        if (addonsRes.status === 'fulfilled' && addonsRes.value?.data) {
          setDbAddons(addonsRes.value.data);
        } else {
          setDbAddons([]);
        }
      } finally {
        setLoading(false);
        setMethodsLoading(false);
      }
    };
    init();
  }, [planId, searchParams]);

  const isDomainPlan = registryPlan?.category === 'domains';
  const transferId = searchParams.get('transfer');
  const renewalId = searchParams.get('renewal');
  const domainKind: DomainOperationKind = renewalId ? 'renew' : transferId ? 'transfer' : 'register';
  const [domainPricing, setDomainPricing] = useState<{ book: DomainPriceBook; quote: DomainQuote | null; blocked: string | null; expires: string | null; registrarLive?: boolean; registrarMessage?: string | null } | null>(null);
  const domainRegistrarOffline = isDomainPlan && domainPricing?.registrarLive === false;
  const domainCheckoutBlocked = isDomainPlan && domainPricing?.registrarLive !== true;
  useEffect(() => {
    if (!isDomainPlan || !planId) return;
    let alive = true;
    const params = new URLSearchParams({ plan: planId, kind: domainKind, years: String(termYears) });
    if (renewalId) params.set('renewal', renewalId);
    fetch(`/api/domains/pricing/?${params}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!alive || !body?.book) return;
        setDomainPricing(body);
        if (body.quote && body.quote.years !== termYears) setTermYears(body.quote.years);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isDomainPlan, planId, domainKind, termYears, renewalId, user?.id]);
  const domainBook = domainPricing?.book || buildPriceBook();
  const domainRate = isDomainPlan ? domainBook.rates.find((row) => row.planId === planId) : undefined;
  const domainLeft = domainKind === 'renew' ? remainingYears(domainPricing?.expires) : 0;
  const domainRange = domainRate ? termRange(domainRate, domainKind, domainLeft) : { min: 1, max: 10 };
  const domainQuote = isDomainPlan && planId
    ? domainPricing?.quote?.years === termYears
      ? domainPricing.quote
      : quoteDomain(domainBook, planId, domainKind, termYears, { remainingYears: domainLeft })
    : null;

  const basePrice = plan ? Number(plan.price_monthly) : 0;
  const cycle = cycleConfig[billingCycle];
  const addonPrices: Record<string, number> = dbAddons.reduce((acc: any, addon: any) => {
    acc[addon.id] = Number(addon.price_monthly ?? addon.price ?? 0);
    return acc;
  }, {});
  const panelPrice = 0;
  const addonTotal = addons.reduce((sum, id) => sum + (addonPrices[id] || 0), 0);

  const math = calculateCheckoutTotals({
    baseMonthly: basePrice,
    panelMonthly: panelPrice,
    addonMonthlyTotal: addonTotal,
    billingCycle,
    termMonths,
    termYears: registryPlan?.category === 'domains' ? termYears : 1,
    domainTermAmount: domainQuote ? domainQuote.totalPaise / 100 : null,
    planTier: plan?.tier,
    coupon,
    availableCreditInr: walletBalanceInr,
    applyWalletCredit: useCredits,
    includeGst,
    taxRate: taxPresentation.taxRate,
  });

  const subtotal = math.subtotalBeforeCoupon;
  const couponDiscount = math.couponDiscount;
  const amount = math.payableTotal;
  const savings = math.cycleSavings;
  const chargeQuote = convertInrToChargeCurrency(amount, taxPresentation.chargeCurrency);

  useEffect(() => {
    if (!paymentSettings) return;
    if (billingCountry !== 'IN' && paymentSettings.stripe_enabled) {
      setPaymentMethod('stripe');
      return;
    }
    if (paymentSettings.razorpay_enabled) setPaymentMethod('razorpay');
    else if (paymentSettings.stripe_enabled) setPaymentMethod('stripe');
    else if (paymentSettings.upi_enabled) setPaymentMethod('upi_manual');
    else if (paymentSettings.bank_transfer_enabled) setPaymentMethod('bank_transfer');
  }, [billingCountry, paymentSettings]);

  useEffect(() => {
    if (searchParams.get('stripe') !== 'cancel') return;
    const cancelledId = searchParams.get('order_id') || '';
    setError('Payment cancelled. No charge was made. You can try again.');
    if (cancelledId) void reportPaymentAttempt(cancelledId, 'cancelled', 'Customer left Stripe checkout');
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('stripe') !== 'success') return;
    const orderId = searchParams.get('order_id') || '';
    const sessionId = searchParams.get('session_id') || '';
    if (!orderId || !sessionId) {
      setError('Stripe return is missing the checkout session. Payment is not confirmed.');
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch('/api/payments/stripe-confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ order_id: orderId, session_id: sessionId }),
      });
      if (cancelled) return;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(String(err.error || 'Stripe payment could not be confirmed.'));
        return;
      }
      setOrderId(orderId);
      setPaidByRazorpay(true);
      setConfirmed(true);
    })().catch(() => {
      if (!cancelled) setError('Stripe payment could not be confirmed.');
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    setCouponError(null);
    const res = await fetch('/api/checkout/coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: couponCode.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    const data = (json.data || json) as { code?: string; discount_type?: string; discount_value?: number; error?: string };
    const apiError =
      typeof json.error === 'string'
        ? json.error
        : json.error && typeof json.error === 'object' && typeof json.error.message === 'string'
          ? json.error.message
          : data.error;
    if (!res.ok || !data?.code) {
      setCouponError(apiError || 'Invalid or expired coupon code.');
      setCouponLoading(false);
      return;
    }
    setCoupon({
      code: String(data.code),
      discount_type: String(data.discount_type || ''),
      discount_value: Number(data.discount_value || 0),
    });
    setOrderId(null);
    setFulfilledImmediately(false);
    setCouponError(null);
    setCouponLoading(false);
  };

  const addonsKey = addons.join(',');
  useEffect(() => {
    setOrderId(null);
    setOrderTotal(null);
    setProofUrl('');
    setFulfilledImmediately(false);
    checkoutIdempotencyKey.current =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `chk_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }, [planId, billingCycle, termMonths, termYears, panel, includeGst, useCredits, coupon?.code, addonsKey, billingCountry, billingRegion, buyerGstin, domain, os, location, hostname, sshPublicKey, oneClickApp]);

  useEffect(() => {
    setProofUrl('');
  }, [paymentMethod]);

  const handleCreateOrder = async () => {
    if (!user) {
      setError('Please sign in to continue checkout.');
      router.push('/portal/login?redirect=' + encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname + window.location.search : `/vaulthost/checkout?plan=${planId}`));
      return null;
    }
    if (!plan) return null;
    if (planIsBeta && !betaAcknowledged) {
      setError('Confirm the beta control-plane scope before paying.');
      return null;
    }
    if (taxPresentation.gstinError) {
      setError(taxPresentation.gstinError);
      return null;
    }
    if (taxPresentation.regionError) {
      setError(taxPresentation.regionError);
      return null;
    }
    if (isDomainPlan && domainPricing?.registrarLive !== true) {
      setError(domainPricing?.registrarMessage || 'Domain registration is paused until the registrar connector is live.');
      return null;
    }
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    const res = await fetch('/api/checkout/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Idempotency-Key': checkoutIdempotencyKey.current,
        },
        body: JSON.stringify({
          planId: plan.id,
          planName: plan.name,
          planTier: plan.tier,
          billingCycle,
          termMonths: billingCycle === 'monthly' ? termMonths : undefined,
          termYears: registryPlan?.category === 'domains' ? termYears : undefined,
          domain,
          os,
          one_click_app: oneClickApp || '',
          panel,
          location,
          billing_country: taxPresentation.billingCountry,
          billing_region: billingRegion || null,
          tax_profile: taxPresentation.taxProfileId,
          buyer_gstin:
            taxPresentation.billingCountry === 'IN' ? buyerGstin.trim() || null : null,
          hostname: hostname.trim(),
          ssh_public_key: sshPublicKey.trim(),
          addons,
          coupon_code: coupon?.code || null,
          include_gst: includeGst,
          use_credits: useCredits,
          renewal_service_id: searchParams.get('renewal') || null,
          domain_transfer_id: isDomainPlan && transferId ? transferId : undefined,
          quote_id: searchParams.get('quote') || null,
          custom_vcpu: plan.id === 'custom' || plan.id === 'custom-compute' ? Number(searchParams.get('vcpu') || 4) : undefined,
          custom_ram: plan.id === 'custom' || plan.id === 'custom-compute' ? Number(searchParams.get('ram') || 8) : undefined,
          custom_storage: plan.id === 'custom' || plan.id === 'custom-compute' ? Number(searchParams.get('storage') || 100) : undefined,
          betaAcknowledged: planIsBeta ? betaAcknowledged : false,
          reseller_slug:
            searchParams.get('reseller') ||
            (typeof document !== 'undefined'
              ? decodeURIComponent(
                  document.cookie
                    .split('; ')
                    .find((c) => c.startsWith('vh_reseller_slug='))
                    ?.split('=')[1] || ''
                ) || null
              : null),
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Failed to create order');
        return null;
      }

      const resJson = await res.json();
      setOrderId(resJson.id);
      setOrderTotal(Number.isFinite(Number(resJson.total)) && Number(resJson.total) > 0 ? Number(resJson.total) : null);
      if (resJson.fulfilledImmediately) {
        setFulfilledImmediately(true);
      }
    return resJson;
  };

  const prepareManualOrder = async () => {
    setPreparingOrder(true);
    setError(null);
    try {
      const created = await handleCreateOrder();
      if (created?.fulfilledImmediately) {
        setPaidByRazorpay(true);
        setConfirmed(true);
      }
    } catch {
      setError('Could not create the order. Try again.');
    } finally {
      setPreparingOrder(false);
    }
  };

  const manualOrderGate = (
    <div className="space-y-3 text-center">
      <p className="text-sm text-muted-foreground">
        Create your order to get a payment reference. Include that reference with your transfer.
      </p>
      <button
        type="button"
        onClick={prepareManualOrder}
        disabled={preparingOrder || purchasesPaused || (planIsBeta && !betaAcknowledged)}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
      >
        {preparingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {preparingOrder ? 'Creating order…' : user ? 'Get payment details' : 'Sign in to pay'}
      </button>
    </div>
  );

  const handlePaymentSubmit = async () => {
    if (!plan) return;
    setSubmitting(true);
    setError(null);
    try {
      const supabase = createClient();
      let finalOrderId = orderId;
      let wasAutoFulfilled = fulfilledImmediately;

      if (!finalOrderId) {
        const created = await handleCreateOrder();
        if (!created?.id) { setSubmitting(false); return; }
        finalOrderId = created.id;
        wasAutoFulfilled = Boolean(created.fulfilledImmediately);
      }

      // Free tier, 100% coupon, or paid completely via Wallet Credits
      if (wasAutoFulfilled || amount === 0) {
        setPaidByRazorpay(true);
        setConfirmed(true);
        setSubmitting(false);
        return;
      }

      if (paymentMethod === 'stripe') {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        const createRes = await fetch('/api/payments/create-charge', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ order_id: finalOrderId, provider: 'stripe' }),
        });
        const chargeJson = await createRes.json().catch(() => ({}));
        const checkoutUrl = chargeJson?.data?.client?.checkout_url;
        if (!createRes.ok || !checkoutUrl) {
          setError(chargeJson.error || 'Failed to start Stripe checkout');
          setSubmitting(false);
          return;
        }
        window.location.href = String(checkoutUrl);
        return;
      }

      if (paymentMethod === 'razorpay') {
        setRazorpayLoading(true);
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        const createRes = await fetch(`/api/razorpay/create-order`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ orderId: finalOrderId, receipt: finalOrderId }),
        });
        if (!createRes.ok) {
          const err = await createRes.json().catch(() => ({}));
          setError(err.error || 'Failed to initiate Razorpay payment');
          setRazorpayLoading(false); setSubmitting(false); return;
        }
        const rzpData = await createRes.json();

        await new Promise<void>((resolve, reject) => {
          if ((window as any).Razorpay) { resolve(); return; }
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay'));
          document.body.appendChild(script);
        });

        const attemptOrderId = String(finalOrderId);
        let settled = false;
        let failure = '';
        const rzp = new (window as any).Razorpay({
          key: rzpData.key_id, amount: rzpData.amount, currency: rzpData.currency,
          name: 'ELSxGlobal VaultHost', description: `Order ${finalOrderId}`, order_id: rzpData.id,
          prefill: { email: user?.email || '' }, theme: { color: '#0ea5e9' },
          handler: async (response: any) => {
            settled = true;
            const verifyRes = await fetch(`/api/razorpay/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: rzpData.id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                orderId: finalOrderId,
              }),
            });
            if (verifyRes.ok) {
              setPaidByRazorpay(true);
              setConfirmed(true);
            }
            else { const err = await verifyRes.json().catch(() => ({})); setError(err.error || 'Payment verification failed'); }
            setRazorpayLoading(false); setSubmitting(false);
          },
          modal: {
            ondismiss: () => {
              if (settled) return;
              setError(failure ? `Payment failed: ${failure}` : 'Payment cancelled. No charge was made. You can try again.');
              setRazorpayLoading(false);
              setSubmitting(false);
              void reportPaymentAttempt(attemptOrderId, failure ? 'failed' : 'cancelled', failure || 'Customer closed Razorpay checkout');
            },
          },
        });
        rzp.on?.('payment.failed', (event: { error?: { description?: string } }) => {
          failure = event?.error?.description || 'The payment was declined.';
        });
        rzp.open();
        return;
      }

      // Manual payment (UPI / Bank transfer)
      const { data: sessionData } = await supabase.auth.getSession();
      const manualToken = sessionData.session?.access_token;
      const manualRes = await fetch(`/api/payments/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${manualToken}` },
        body: JSON.stringify({ action: 'mark-manual-payment', orderId: finalOrderId, paymentMethod, proofUrl }),
      });
      if (!manualRes.ok) {
        const err = await manualRes.json().catch(() => ({}));
        setError(err.error || 'Failed to submit payment'); setSubmitting(false); return;
      }

      try {
        await fetch('/api/portal/mail-event/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'order_placed',
            orderId: finalOrderId,
            planName: plan.name,
          }),
        });
      } catch (e) {
        console.error('Email notification failed:', e);
      }

      setConfirmed(true);
    } catch (err) {
      setRazorpayLoading(false);
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="text-center py-24">
        <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <p className="text-lg font-semibold mb-2">Plan Not Found</p>
        <p className="text-sm text-muted-foreground mb-6">Select a hosting plan to begin checkout.</p>
        <Link href="/vaulthost/pricing" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground">
          View Plans <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  if (confirmed) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4">
        <div className="liquid-glass-card rounded-3xl p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-good/10 border border-good/20 mx-auto mb-6">
            <Check className="h-8 w-8 text-good" />
          </div>
          <h2 className="text-2xl font-semibold mb-3">{paidByRazorpay ? 'Payment received' : 'Payment submitted'}</h2>
          <p className="text-sm text-muted-foreground mb-6">
            {paidByRazorpay
              ? 'Your payment was accepted. Your order is paid and moves to activation. Track it in the portal. A webhook is a backup if this page closed early; it is not a second approval.'
              : 'This was a UPI or bank transfer with proof. Staff verify that payment manually. A verification clock is not published. A Razorpay webhook does not cover this path.'}
          </p>
          <div className="liquid-glass rounded-2xl p-4 mb-6 text-left">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Order ID</span>
              <span className="text-sm font-mono font-medium">{orderId?.slice(0, 8).toUpperCase()}</span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Plan</span>
              <span className="text-sm font-medium">{plan.name}</span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Amount</span>
              <span className="text-sm font-medium">Rs {amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Status</span>
              <span className={`text-sm px-2 py-0.5 rounded-full border ${paidByRazorpay ? 'bg-good/10 text-good border-good/20' : 'bg-warn/10 text-warn border-warn/20'}`}>
                {paidByRazorpay ? 'Paid' : 'Pending verification'}
              </span>
            </div>
          </div>
          <div className="flex gap-3">
            <Link href="/portal" className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-medium">
              Track Order <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/pricing" className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl liquid-glass text-sm font-medium">
              Browse Plans
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-12 px-4">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">Checkout</h1>
        {searchParams.get('renewal') && (
          <p className="mb-4 text-sm text-text-secondary-v4 rounded-lg border border-hairline bg-ink-surface px-3 py-2">
            {isDomainPlan
              ? 'This payment extends your existing domain registration.'
              : 'This payment renews the server you already have. It does not create a second server. The next period starts when this payment is confirmed.'}
          </p>
        )}
        <p className="text-sm text-muted-foreground">Complete your hosting order securely</p>
        {domainRegistrarOffline ? (
          <p role="alert" className="mt-4 text-sm text-red-500 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2">
            {domainPricing?.registrarMessage || 'Domain registration is paused until the registrar connector is live.'}
          </p>
        ) : null}
      </div>

      {error && (
        <div className="liquid-glass rounded-xl p-3 mb-6 border-destructive/30 bg-destructive/5 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {planIsBeta && (
        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-text-secondary-v4">
          <p className="font-medium text-text-primary-v4 mb-2">
            Beta SKU{registryPlan?.name ? `: ${registryPlan.name}` : ''}
          </p>
          <p className="mb-3">
            {registryPlan?.short_description ||
              'This product is a paid control plane. Live global fleet push is not included until the adapter is online.'}
          </p>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1"
              checked={betaAcknowledged}
              onChange={(e) => setBetaAcknowledged(e.target.checked)}
            />
            <span>I understand this is a beta control-plane purchase, not a live global CDN/WAF/AI fleet.</span>
          </label>
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_380px] gap-8">
        {/* Left column: Auth + Payment */}
        <div className="space-y-6">
          {/* Account */}
          <div className="liquid-glass-card rounded-2xl p-6">
            <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs">1</span>
              Account
            </h2>
            {user ? (
              <div className="liquid-glass rounded-xl p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{user.email}</p>
                  <p className="text-xs text-good">Authenticated</p>
                </div>
                <Check className="h-4 w-4 text-good" />
              </div>
            ) : (
              <div className="flex gap-3">
                <Link href={`/portal/login?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname + window.location.search : `/vaulthost/checkout?plan=${planId}`)}`} className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium">
                  Sign In
                </Link>
                <Link href={`/portal/signup?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname + window.location.search : `/vaulthost/checkout?plan=${planId}`)}`} className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl liquid-glass text-sm font-medium">
                  Create Account
                </Link>
              </div>
            )}
          </div>

          {/* Domain & Server Config */}
          <div className="liquid-glass-card rounded-2xl p-6">
            <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs">2</span>
              {needsServerConfig ? 'Domain & Server Configuration' : 'Origin / domain'}
            </h2>
            <div className="space-y-5">
              <div className={math.isFixedAnnualProduct ? '' : 'grid sm:grid-cols-2 gap-4'}>
                <div>
                  <label className="text-sm font-medium mb-1.5 block">Primary Domain</label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={domain}
                      readOnly={isDomainPlan && domainKind !== 'register'}
                      onChange={(e) => setDomain(e.target.value)}
                      placeholder="example.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  {math.isFixedAnnualProduct && registryPlan?.category === 'domains' ? (
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {domainKind === 'transfer'
                        ? 'After payment, our team reviews and submits this transfer.'
                        : domainKind === 'renew'
                          ? 'The extra time is added to this domain after payment.'
                          : 'Enter the full domain name, including the extension. Availability is checked before payment.'}
                    </p>
                  ) : null}
                </div>
                {!math.isFixedAnnualProduct && needsServerConfig && (
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Server Hostname <span className="text-xs text-muted-foreground font-normal">(optional)</span></label>
                    <input
                      type="text"
                      value={hostname}
                      onChange={(e) => setHostname(e.target.value)}
                      placeholder="node-01.example.com"
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                )}
              </div>

              {!math.isFixedAnnualProduct && needsServerConfig && (
                <>
                  <div>
                    <label className="text-sm font-medium mb-2 block">Operating System</label>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {osOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOs(opt.id)}
                          className={`p-3 rounded-xl border-2 text-left transition-colors ${os === opt.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                        >
                          <p className="text-sm font-medium">{opt.label}</p>
                          <p className="text-xs text-muted-foreground">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-1.5 block">
                      SSH Public Key <span className="text-xs text-muted-foreground font-normal">(optional — injected via Cloud-Init for passwordless root access)</span>
                    </label>
                    <textarea
                      value={sshPublicKey}
                      onChange={(e) => setSshPublicKey(e.target.value)}
                      placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... user@laptop"
                      rows={2}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">One-click app <span className="text-xs text-muted-foreground font-normal">(optional)</span></label>
                    <input
                      type="text"
                      value={appQuery}
                      onChange={(e) => setAppQuery(e.target.value)}
                      placeholder="Search apps"
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-sm mb-2"
                    />
                    <select
                      value={oneClickApp}
                      onChange={(e) => setOneClickApp(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-sm"
                    >
                      <option value="">No app — plain server</option>
                      {catalogApps
                        .filter((app) => app.id === oneClickApp || `${app.name} ${app.id} ${app.category}`.toLowerCase().includes(appQuery.trim().toLowerCase()))
                        .map((app) => (
                          <option key={app.id} value={app.id}>{app.name} · {app.category}</option>
                        ))}
                    </select>
                    <p className="text-xs text-muted-foreground mt-2">
                      {catalogApps.length} apps. Once the server is delivered, One-click apps in the portal has this app ready to install.
                    </p>
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Control Panel</label>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {panelOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPanel(opt.id)}
                          className={`p-3 rounded-xl border-2 text-left transition-colors ${panel === opt.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                        >
                          <p className="text-sm font-medium">{opt.label}</p>
                          <p className="text-xs text-muted-foreground">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Server Location (India GA)</label>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {locationOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLocation(opt.id)}
                          className={`p-3 rounded-xl border-2 text-left transition-colors ${location === opt.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                        >
                          <p className="text-sm font-medium">{opt.label}</p>
                          <p className="text-xs text-muted-foreground">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Dubai / Singapore / EU / US regions are quote-only until nodes are live.{' '}
                      <Link href="/contact?intent=quote&product=international-region" className="text-signal underline">
                        Request quote
                      </Link>
                    </p>
                  </div>
                </>
              )}

              <>
                  <div>
                    <label className="text-sm font-medium mb-2 block">Billing country</label>
                    <select
                      value={billingCountry}
                      onChange={(e) => {
                        setBillingCountry(e.target.value);
                        setBillingRegion('');
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm"
                    >
                      {billingCountryOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground mt-2">
                      Books stay INR. Tax follows the buyer country snapshot. Charge currency follows
                      the buyer country. Missing country uses the checkout default of India.
                      Automated foreign remittance is not shipped. FX is an estimated snapshot.
                    </p>
                  </div>

                  {billingCountry === 'US' || billingCountry === 'CA' ? (
                    <div>
                      <label className="text-sm font-medium mb-2 block">
                        {billingCountry === 'US' ? 'Billing state' : 'Billing province'}
                      </label>
                      <select
                        value={billingRegion}
                        onChange={(e) => setBillingRegion(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm"
                      >
                        <option value="">Select</option>
                        {(billingCountry === 'US' ? US_STATE_OPTIONS : CA_PROVINCE_OPTIONS).map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                      {taxPresentation.regionError ? (
                        <p className="text-xs text-destructive mt-1">{taxPresentation.regionError}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {taxPresentation.billingCountry === 'IN' ? (
                    <div>
                      <label className="text-sm font-medium mb-2 block">GSTIN (optional · B2B)</label>
                      <input
                        value={buyerGstin}
                        onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
                        maxLength={15}
                        placeholder="15-character GSTIN"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm font-mono"
                      />
                      {taxPresentation.gstinError ? (
                        <p className="text-xs text-destructive mt-1">{taxPresentation.gstinError}</p>
                      ) : null}
                    </div>
                  ) : null}
              </>

              <div>
                <label className="text-sm font-medium mb-4 block text-lg">Optional Add-ons & Licensing</label>
                
                {Object.entries(
                  dbAddons.reduce((acc, addon) => {
                    const cat = addon.category || 'other';
                    if (!acc[cat]) acc[cat] = [];
                    acc[cat].push(addon);
                    return acc;
                  }, {} as Record<string, any[]>)
                ).map(([category, catAddons]: [string, any]) => (
                  <div key={category} className="mb-6">
                    <h4 className="text-sm font-semibold mb-3 capitalize text-muted-foreground tracking-wider">{category.replace('_', ' ')} Options</h4>
                    <div className="space-y-2">
                      {catAddons.map((addon: any) => (
                        <label key={addon.id} className="flex items-center justify-between liquid-glass rounded-xl p-3 cursor-pointer hover:border-signal/30 transition-colors border border-transparent">
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={addons.includes(addon.id)}
                              onChange={(e) => {
                                if (e.target.checked) setAddons([...addons, addon.id]);
                                else setAddons(addons.filter((a) => a !== addon.id));
                              }}
                              className="h-4 w-4 rounded text-signal focus:ring-signal bg-background border-border"
                            />
                            <div>
                              <span className="text-sm font-medium block">{addon.name}</span>
                              {addon.description && <span className="text-xs text-muted-foreground block">{addon.description}</span>}
                            </div>
                          </div>
                          <span className="text-sm font-semibold text-signal">+Rs {addon.price_monthly}/mo</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Payment */}
          <div className="liquid-glass-card rounded-2xl p-6">
            <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs">3</span>
              Payment Method
            </h2>

            <div className="space-y-3 mb-6">
              {methodsLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading payment methods…
                </div>
              )}

              {!methodsLoading && (methodsError || !paymentSettings?.has_any_method) && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
                  <p className="font-medium text-destructive mb-1">Payment methods unavailable</p>
                  <p className="text-muted-foreground text-xs mb-3">
                    {methodsError ||
                      `Online checkout is temporarily unavailable. Contact ${CONTACT.email.sales} or ${CONTACT.phone.primary} to complete your order.`}
                  </p>
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={async () => {
                      setMethodsLoading(true);
                      setMethodsError(null);
                      try {
                        const r = await fetch('/api/payments/methods', { cache: 'no-store' });
                        if (!r.ok) throw new Error('retry_failed');
                        const methods = await r.json();
                        setPaymentSettings(methods);
                        if (methods.razorpay_enabled) setPaymentMethod('razorpay');
                        else if (methods.stripe_enabled) setPaymentMethod('stripe');
                        else if (methods.upi_enabled) setPaymentMethod('upi_manual');
                        else if (methods.bank_transfer_enabled) setPaymentMethod('bank_transfer');
                        else setPaymentMethod(null);
                      } catch {
                        setMethodsError('Still unable to load payment methods. Please refresh the page.');
                      } finally {
                        setMethodsLoading(false);
                      }
                    }}
                  >
                    Retry loading methods
                  </button>
                </div>
              )}

              {paymentSettings?.stripe_enabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('stripe')}
                  className={`w-full p-4 rounded-xl border-2 flex items-center gap-3 transition-colors text-left ${paymentMethod === 'stripe' ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <CreditCard className="h-5 w-5 text-signal" />
                  <div>
                    <p className="font-medium text-sm">Stripe</p>
                    <p className="text-xs text-muted-foreground">
                      Card checkout in {taxPresentation.chargeCurrency}
                    </p>
                  </div>
                </button>
              )}

              {paymentSettings?.razorpay_enabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('razorpay')}
                  className={`w-full p-4 rounded-xl border-2 flex items-center gap-3 transition-colors text-left ${paymentMethod === 'razorpay' ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <CreditCard className="h-5 w-5 text-signal" />
                  <div>
                    <p className="font-medium text-sm">Razorpay</p>
                    <p className="text-xs text-muted-foreground">Credit/Debit card, Net banking, Wallet (India)</p>
                  </div>
                </button>
              )}

              {paymentSettings?.upi_enabled && (
                <div>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('upi_manual')}
                    className={`w-full p-4 rounded-xl border-2 flex items-center gap-3 transition-colors text-left ${paymentMethod === 'upi_manual' ? 'border-primary bg-primary/5' : 'border-border'}`}
                  >
                    <QrCode className="h-5 w-5 text-good" />
                    <div>
                      <p className="font-medium text-sm">UPI / QR Code</p>
                      <p className="text-xs text-muted-foreground">Scan QR with any UPI app, upload proof</p>
                    </div>
                  </button>

                  {paymentMethod === 'upi_manual' && paymentSettings?.upi_id && (
                    <div className="mt-4 liquid-glass rounded-2xl p-6">
                      {orderId ? (
                        <QRPaymentCanvas
                          upiId={paymentSettings.upi_id}
                          payeeName={paymentSettings.upi_display_name || 'ELSxGlobal'}
                          amount={orderTotal ?? amount}
                          orderId={orderId}
                          customQrUrl={paymentSettings.custom_qr_image_url || undefined}
                          onProofUpload={(url) => setProofUrl(url)}
                        />
                      ) : manualOrderGate}
                    </div>
                  )}
                </div>
              )}

              {paymentSettings?.bank_transfer_enabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`w-full p-4 rounded-xl border-2 flex items-center gap-3 transition-colors text-left ${paymentMethod === 'bank_transfer' ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <Building2 className="h-5 w-5 text-warn" />
                  <div>
                    <p className="font-medium text-sm">Bank Transfer</p>
                    <p className="text-xs text-muted-foreground">NEFT/IMPS with proof upload</p>
                  </div>
                </button>
              )}
            </div>

            {/* Bank transfer details + proof upload */}
            {paymentMethod === 'bank_transfer' && paymentSettings?.bank_transfer_enabled && !orderId && (
              <div className="mb-4 liquid-glass rounded-2xl p-6">{manualOrderGate}</div>
            )}
            {paymentMethod === 'bank_transfer' && paymentSettings?.bank_transfer_enabled && orderId && (
              <div className="mb-4 p-4 rounded-xl bg-warn/5 border border-warn/20 space-y-3">
                <p className="text-sm font-medium">Bank Transfer Details</p>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>Order Reference: <span className="font-mono font-medium text-foreground">{orderId.slice(0, 8).toUpperCase()}</span></p>
                  <p>Amount: <span className="font-medium text-foreground">₹{(orderTotal ?? amount).toLocaleString('en-IN')}</span></p>
                  <p>Account Name: <span className="font-medium text-foreground">{paymentSettings.bank_account_name || 'N/A'}</span></p>
                  <p>Account Number: <span className="font-medium text-foreground">{paymentSettings.bank_account_number || 'N/A'}</span></p>
                  <p>IFSC Code: <span className="font-medium text-foreground">{paymentSettings.bank_ifsc || 'N/A'}</span></p>
                  <p>Bank: <span className="font-medium text-foreground">{paymentSettings.bank_name || 'N/A'}</span></p>
                </div>
                <div className="pt-2">
                  <label className="text-sm font-medium block mb-2">Upload Payment Proof</label>
                  <input
                    type="file"
                    accept={PROOF_ACCEPT}
                    disabled={bankUploading}
                    onChange={async (e) => {
                      const input = e.target;
                      const file = input.files?.[0];
                      if (!file || !user) return;
                      setBankUploading(true);
                      setError(null);
                      setProofUrl('');
                      try {
                        setProofUrl(await uploadPaymentProof(orderId, file));
                      } catch (err) {
                        input.value = '';
                        setError(err instanceof Error ? err.message : 'Failed to upload proof');
                      } finally {
                        setBankUploading(false);
                      }
                    }}
                    className="block w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:font-medium file:cursor-pointer"
                  />
                  {bankUploading && <p className="text-xs text-muted-foreground mt-1">Uploading…</p>}
                  {proofUrl && <p className="text-xs text-good mt-1">Proof uploaded successfully</p>}
                </div>
              </div>
            )}

            <PublicTrustBadges className="mb-3" />
            {/* Pay button with trust badges */}
            {amount === 0 ? (
              <button
                type="button"
                onClick={handlePaymentSubmit}
                disabled={submitting || purchasesPaused || (planIsBeta && !betaAcknowledged) || Boolean(taxPresentation.gstinError) || domainCheckoutBlocked}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-good text-black font-semibold disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {submitting ? 'Activating...' : 'Activate Free / Credit Order Now'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePaymentSubmit}
                disabled={
                  purchasesPaused ||
                  methodsLoading ||
                  !paymentMethod ||
                  submitting ||
                  razorpayLoading ||
                  (planIsBeta && !betaAcknowledged) ||
                  Boolean(taxPresentation.gstinError) ||
                  Boolean(taxPresentation.regionError) ||
                  domainCheckoutBlocked ||
                  ((paymentMethod === 'upi_manual' || paymentMethod === 'bank_transfer') && !proofUrl)
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-medium disabled:opacity-50"
              >
                {methodsLoading || razorpayLoading || submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                {methodsLoading
                  ? 'Loading payment options…'
                  : razorpayLoading
                    ? 'Opening Razorpay...'
                    : submitting
                      ? 'Processing...'
                      : billingCycle === 'pay_as_you_go' && !math.isFixedAnnualProduct
                        ? `Authorize Prepaid Cap ₹${amount.toLocaleString('en-IN')} (₹${math.hourlyRate}/hr)`
                        : paymentMethod === 'stripe'
                          ? `Pay ${chargeQuote.label}`
                          : paymentMethod === 'upi_manual' || paymentMethod === 'bank_transfer'
                            ? 'Submit payment proof'
                            : `Pay ₹${amount.toLocaleString('en-IN')} Now`}
              </button>
            )}

            {/* Trust badges */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-good" />256-bit SSL Secure</span>
              <span className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-good" />PCI-DSS compliant via Razorpay</span>
              <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-good" />Staff review tickets. A response clock is not published.</span>
            </div>
          </div>
        </div>

        {/* Right column: Sticky Order Summary */}
        <div>
          <div className="sticky top-24">
            <div className="liquid-glass-card rounded-2xl p-6">
              <h2 className="text-base font-semibold mb-4">Order Summary</h2>

              {/* Plan */}
              <div className="liquid-glass rounded-xl p-4 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="font-medium text-sm">{plan.name}</h3>
                    <p className="text-xs text-muted-foreground capitalize">{plan.tier} {math.isFixedAnnualProduct ? 'registration' : 'hosting'}</p>
                  </div>
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {normalizePlanFeatures(plan.features).slice(0, 3).map((f, i) => (
                    <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">{f}</span>
                  ))}
                </div>
              </div>

              {/* Billing cycle toggle (hidden for fixed annual domain/SSL products) */}
              {math.isFixedAnnualProduct ? (
                <div className="mb-4 space-y-3">
                  <div className="p-3 rounded-xl border border-primary/30 bg-primary/5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold">
                        Term: {registryPlan?.category === 'domains' ? `${termYears} year${termYears > 1 ? 's' : ''}` : '1 Year'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {registryPlan?.category === 'domains'
                          ? domainKind === 'transfer'
                            ? 'Transfer includes one year of registration.'
                            : domainKind === 'renew'
                              ? 'Renewals use the renewal price for this extension.'
                              : 'First year at the registration price, extra years at the renewal price.'
                          : 'SSL products stay on a one-year term.'}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-primary">
                      {registryPlan?.category === 'domains' ? `${termYears} yr` : '1 Year'}
                    </span>
                  </div>
                  {registryPlan?.category === 'domains' ? (
                    <div>
                      <label className="text-sm font-medium mb-2 block">{domainKind === 'renew' ? 'Renewal years' : domainKind === 'transfer' ? 'Transfer term' : 'Registration years'} ({domainRange.min}–{domainRange.max})</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {Array.from({ length: domainRange.max >= 1 ? domainRange.max - domainRange.min + 1 : 0 }, (_, i) => domainRange.min + i).map((years) => (
                          <button
                            key={years}
                            type="button"
                            onClick={() => setTermYears(years)}
                            className={`p-2 rounded-lg border-2 text-center transition-all ${
                              termYears === years
                                ? 'border-primary bg-primary/10 shadow-sm'
                                : 'border-border/60 hover:border-border'
                            }`}
                          >
                            <p className="text-xs font-semibold">{years}</p>
                            <p className="text-[10px] text-muted-foreground">{years === 1 ? 'yr' : 'yrs'}</p>
                          </button>
                        ))}
                      </div>
                      {domainPricing?.blocked ? <p role="alert" className="text-xs text-red-500 mt-2">{domainPricing.blocked}</p> : null}
                      {domainQuote ? (
                        <dl className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                          {domainQuote.lines.map((line) => (
                            <div key={line.label} className="flex justify-between gap-2"><dt>{line.label}</dt><dd>{formatPaise(line.paise)}</dd></div>
                          ))}
                          {domainQuote.discountPaise > 0 ? (
                            <div className="flex justify-between gap-2 text-emerald-500"><dt>{domainQuote.discountReasons.join(', ')}</dt><dd>−{formatPaise(domainQuote.discountPaise)}</dd></div>
                          ) : null}
                          <div className="flex justify-between gap-2"><dt>Next renewal</dt><dd>{formatPaise(domainQuote.nextRenewalPaise)}/yr</dd></div>
                        </dl>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium">Billing Cycle</label>
                    <span className="text-[11px] text-muted-foreground font-mono">INR books · charge {taxPresentation.chargeCurrency}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(cycleConfig) as BillingCycle[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBillingCycle(c)}
                        className={`p-2.5 rounded-xl border-2 text-center transition-all ${
                          billingCycle === c
                            ? 'border-primary bg-primary/10 shadow-sm'
                            : 'border-border/60 hover:border-border'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-tight">{cycleConfig[c].label}</p>
                        {cycleConfig[c].discount > 0 ? (
                          <p className="text-[10px] text-good mt-0.5 font-medium">{Math.round(cycleConfig[c].discount * 100)}% off</p>
                        ) : c === 'pay_as_you_go' ? (
                          <p className="text-[10px] text-primary mt-0.5 font-medium">Hourly Metered</p>
                        ) : (
                          <p className="text-[10px] text-muted-foreground mt-0.5">On-Demand</p>
                        )}
                      </button>
                    ))}
                  </div>
                  {billingCycle === 'pay_as_you_go' && (
                    <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
                      Pay As You Go bills the same 30-day prepaid amount as monthly (₹{math.subtotalBeforeCoupon.toLocaleString('en-IN')}). The ₹{math.hourlyRate}/hr figure is the monthly price divided across the term. Unused hours are not credited to the wallet.
                    </p>
                  )}
                  {billingCycle === 'monthly' && (
                    <div className="mt-3">
                      <label className="text-sm font-medium mb-2 block">Prepaid term (1–5 months)</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {MONTHLY_TERM_OPTIONS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setTermMonths(m)}
                            className={`p-2 rounded-lg border-2 text-center transition-all ${
                              termMonths === m
                                ? 'border-primary bg-primary/10 shadow-sm'
                                : 'border-border/60 hover:border-border'
                            }`}
                          >
                            <p className="text-xs font-semibold">{m}</p>
                            <p className="text-[10px] text-muted-foreground">{m === 1 ? 'mo' : 'mos'}</p>
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-2">
                        You pay for {termMonths} month{termMonths > 1 ? 's' : ''} upfront at the monthly rate (no 6/12 discount). Service renews after {termMonths} month{termMonths > 1 ? 's' : ''}.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Price breakdown */}
              <div className="space-y-2 mb-4 pb-4 border-b border-border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Base ({math.isFixedAnnualProduct ? (registryPlan?.category === 'domains' ? `${termYears} year${termYears > 1 ? 's' : ''}` : '1 Year') : billingCycle === 'monthly' ? `${termMonths} mo` : cycle.label})</span>
                  <span>
                    {billingCycle === 'pay_as_you_go' && !math.isFixedAnnualProduct
                      ? `₹${math.hourlyRate}/hr (cap ₹${math.baseTermAmount.toLocaleString('en-IN')})`
                      : `₹${math.baseTermAmount.toLocaleString('en-IN')}`
                    }
                  </span>
                </div>
                {panelPrice > 0 && !math.isFixedAnnualProduct && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground capitalize">{panel} panel</span>
                    <span>₹{math.panelTermAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {addons.map((id) => (
                  <div key={id} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground capitalize">{dbAddons.find(a => a.id === id)?.name || id}</span>
                    <span>₹{((addonPrices[id] || 0) * math.multiplier).toLocaleString('en-IN')}</span>
                  </div>
                ))}
                {savings > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-good inline-flex items-center gap-1"><Tag className="h-3 w-3" />Billing Discount</span>
                    <span className="text-good">- ₹{savings.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {coupon && couponDiscount > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-good inline-flex items-center gap-1"><Tag className="h-3 w-3" />Coupon ({coupon.code})</span>
                    <span className="text-good">- ₹{couponDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{taxPresentation.taxLineLabel}</span>
                  <span>+ ₹{math.taxAmount.toLocaleString('en-IN')}</span>
                </div>
                {math.creditApplied > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-good">Wallet Credit Applied</span>
                    <span className="text-good">- ₹{math.creditApplied.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Tax follows buyer billing country & Wallet Options */}
              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-muted/20">
                  <span className="text-muted-foreground">{taxPresentation.invoiceNote}</span>
                  <span className="text-foreground font-medium">{taxPresentation.chargeCurrency}</span>
                </div>
                {walletBalanceInr > 0 && (
                  <label className="flex items-center justify-between text-xs cursor-pointer p-2 rounded-lg bg-good/5 border border-good/20">
                    <span className="text-good font-medium">Apply Wallet Credit (₹{walletBalanceInr.toLocaleString('en-IN')} avail)</span>
                    <input type="checkbox" checked={useCredits} onChange={(e) => setUseCredits(e.target.checked)} className="rounded" />
                  </label>
                )}
              </div>

              {/* Coupon Code Input */}
              <div className="mb-4">
                <label className="text-sm font-medium mb-1.5 block">Have a coupon?</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); if (coupon) setCoupon(null); }}
                    placeholder="COUPON CODE"
                    className="flex-1 px-3 py-2 rounded-xl bg-background border border-border text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    disabled={couponLoading || !couponCode.trim() || !!coupon}
                    className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50 shrink-0"
                  >
                    {coupon ? '✓' : couponLoading ? '...' : 'Apply'}
                  </button>
                </div>
                {couponError && <p className="text-xs text-destructive mt-1">{couponError}</p>}
                {coupon && <p className="text-xs text-good mt-1">✓ Coupon applied — {coupon.discount_type === 'percentage' ? `${coupon.discount_value}% off` : `₹${coupon.discount_value} off`}</p>}
              </div>

              {/* Total */}
              <div className="flex items-center justify-between mb-4">
                <span className="font-semibold">Total Payable</span>
                <div className="text-right">
                  <p className="text-2xl font-bold">
                    {billingCycle === 'pay_as_you_go' && !math.isFixedAnnualProduct
                      ? `₹${math.hourlyRate}/hr`
                      : chargeQuote.chargeCurrency === 'INR'
                        ? `₹${amount.toLocaleString('en-IN')}`
                        : chargeQuote.label
                    }
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {billingCycle === 'pay_as_you_go' && !math.isFixedAnnualProduct
                      ? `prepaid cap ₹${amount.toLocaleString('en-IN')}/mo`
                      : math.isFixedAnnualProduct
                        ? (registryPlan?.category === 'domains'
                          ? `for ${termYears} year${termYears > 1 ? 's' : ''} registration`
                          : 'for 1 year')
                        : `per ${cycle.suffix}`}
                  </p>
                </div>
              </div>

              {/* Trust mini-badges */}
              <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground text-center">
                <div className="flex items-center justify-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-good" />
                  <span>Secure checkout · All sales final</span>
                </div>
                <p className="text-[11px] leading-snug max-w-xs">
                  By placing this order you agree that fees are non-refundable once paid. See{' '}
                  <a href="/terms/" className="underline hover:text-foreground">
                    Terms
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
