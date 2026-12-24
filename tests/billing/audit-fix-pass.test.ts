import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import { amountsMatch, expectedStripeMinor, inrToPaise, razorpayPaidPaise, stripePaidMinor } from '@/lib/billing/paymentAmount';
import { hashCheckoutBody, normalizeIdempotencyKey } from '@/lib/billing/checkoutIdempotency';
import { consumeRateLimit, CHECKOUT_RATE_LIMIT, __resetRateLimitForTests } from '@/lib/http/rateLimit';
import { bindIntentToVerifiedUser, rolesFromVerifiedUser } from '@/lib/action-gateway/bindActor';
import { apiKeyScopeAllows } from '@/lib/auth/cloudRequestUser';
import { getPlan } from '@/lib/platform/plan-registry';
import { resolveTaxProfile } from '@/lib/billing/taxProfiles';
import { US_STATE_SALES_TAX, CA_PROVINCE_TAX } from '@/lib/billing/countryTaxRegistry';
import type { ActionIntent } from '@/lib/action-gateway/types';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('audit fix pass — payment amount and FX guards', () => {
  it('matches Razorpay paise and rejects underpay', () => {
    expect(inrToPaise(1480)).toBe(148000);
    expect(amountsMatch(148000, 148000)).toBe(true);
    expect(amountsMatch(147999, 148000)).toBe(false);
    expect(razorpayPaidPaise({ amount: 148000 })).toBe(148000);
  });

  it('uses locked Stripe minor units and fails closed without a lock on non-INR', () => {
    expect(stripePaidMinor({ amount_total: 1999 })).toBe(1999);
    expect(expectedStripeMinor({ charge_amount_minor: 1999, charge_currency: 'USD', total: 1480 })).toBe(1999);
    expect(expectedStripeMinor({ charge_currency: 'USD', total: 1480 })).toBe(0);
    expect(expectedStripeMinor({ charge_currency: 'INR', total: 1480 })).toBe(148000);
  });
});

describe('audit fix pass — checkout idempotency and rate limit', () => {
  beforeEach(() => __resetRateLimitForTests());

  it('requires an 8–128 character Idempotency-Key', () => {
    expect(normalizeIdempotencyKey('short')).toBeNull();
    expect(normalizeIdempotencyKey('retry-key-01')).toBe('retry-key-01');
    expect(hashCheckoutBody({ planId: 'vps-standard' })).toHaveLength(64);
  });

  it('exhausts the checkout budget and fails closed', () => {
    for (let i = 0; i < CHECKOUT_RATE_LIMIT.limit; i += 1) {
      expect(consumeRateLimit('checkout:test', CHECKOUT_RATE_LIMIT).ok).toBe(true);
    }
    expect(consumeRateLimit('checkout:test', CHECKOUT_RATE_LIMIT).ok).toBe(false);
  });

  it('wires checkout create to require Idempotency-Key and rate limit', () => {
    const src = read('app/api/checkout/create/route.ts');
    expect(src).toMatch(/Idempotency-Key header is required/);
    expect(src).toMatch(/claimCheckoutIdempotency/);
    expect(src).toMatch(/CHECKOUT_RATE_LIMIT/);
  });
});

describe('audit fix pass — webhook and Stripe confirm fail closed', () => {
  it('rejects webhook claim failure and amount mismatch', () => {
    const razorpay = read('app/api/webhooks/razorpay/route.ts');
    const stripe = read('app/api/webhooks/stripe/route.ts');
    expect(razorpay).toMatch(/claim\.failed \|\| !claim\.claimed/);
    expect(razorpay).toMatch(/Amount mismatch/);
    expect(stripe).toMatch(/received: false/);
    expect(stripe).toMatch(/Amount mismatch/);
    expect(read('lib/billing/webhookEvents.ts')).toMatch(/failed: true/);
  });

  it('does not treat Stripe query success as payment proof', () => {
    const client = read('app/(vaulthost)/vaulthost/checkout/checkout-client.tsx');
    expect(client).toMatch(/\/api\/payments\/stripe-confirm/);
    expect(read('app/api/payments/stripe-confirm/route.ts')).toMatch(/getUser/);
  });

  it('verifies Razorpay payments server-side and checks ownership', () => {
    const verify = read('app/api/razorpay/verify/route.ts');
    expect(verify).toMatch(/auth\.getUser/);
    expect(verify).toMatch(/Forbidden/);
    expect(verify).toMatch(/fetchRazorpayPayment/);
    expect(verify).toMatch(/amountsMatch/);
  });
});

describe('audit fix pass — authz, entitlements, tax, SKUs', () => {
  it('binds Action Gateway roles from verified app_metadata', () => {
    expect(rolesFromVerifiedUser({ id: 'u1', app_metadata: { role: 'admin' } })).toContain('admin');
    const intent = {
      intentId: '11111111-1111-4111-8111-111111111111',
      actor: { id: 'attacker', type: 'user', tenantId: 'other', roles: ['super_admin'] },
      targetService: 'compute',
      actionVerb: 'delete',
      resourceUri: 'vps://x',
      parameters: {},
      idempotencyKey: 'k',
      createdAt: new Date().toISOString(),
    } as ActionIntent;
    const bound = bindIntentToVerifiedUser(intent, { id: 'u1', app_metadata: { tenant_id: 't1' } });
    expect(bound.actor.id).toBe('u1');
    expect(bound.actor.roles).not.toContain('super_admin');
  });

  it('fails closed on missing API key scopes', () => {
    expect(apiKeyScopeAllows(['dns:read'], 'dns', 'GET')).toBe(true);
    expect(apiKeyScopeAllows(['dns:read'], 'dns', 'POST')).toBe(false);
    expect(apiKeyScopeAllows([], 'storage', 'GET')).toBe(false);
  });

  it('uses combined US and Canada destination rates', () => {
    expect(US_STATE_SALES_TAX.CA).toBe(0.0882);
    expect(CA_PROVINCE_TAX.QC).toBe(0.14975);
    expect(resolveTaxProfile({ billingCountry: 'US', billingRegion: 'CA' }).rate).toBe(0.0882);
    expect(resolveTaxProfile({ billingCountry: 'CA', billingRegion: 'QC' }).rate).toBe(0.14975);
  });

  it('publishes dedicated IP, SSL, and DDoS SKUs from the registry', () => {
    expect(getPlan('dedicated-ip-addon')?.price_monthly_paise).toBe(49900);
    expect(getPlan('ssl-dv-starter')?.category).toBe('ssl');
    expect(getPlan('ddos-protect-starter')?.category).toBe('ddos');
  });

  it('keeps public health redacted and Compose secrets required', () => {
    const health = read('app/api/health/route.ts');
    expect(health).toMatch(/hasValidAdminSecret/);
    expect(health).toMatch(/\{ status:/);
    const compose = read('docker-compose.yml');
    expect(compose).toMatch(/POSTGRES_PASSWORD:\?/);
    expect(compose).toMatch(/JWT_SECRET:\?/);
    expect(compose).toMatch(/SERVICE_KEY:-\$\{SERVICE_ROLE_KEY/);
    expect(compose).toMatch(/NEXT_PUBLIC_RAZORPAY_KEY_ID:-\$\{RAZORPAY_KEY_ID:-\}/);
    expect(compose).not.toMatch(/rzp_test_placeholder/);
    expect(compose).not.toMatch(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/);
    expect(read('scripts/migrate.mjs')).toMatch(/SKIP_MIGRATIONS=true is refused/);
    expect(read('middleware.ts')).toMatch(/\/api\/checkout/);
    expect(read('middleware.ts')).toMatch(/\/api\/payments/);
  });
});
