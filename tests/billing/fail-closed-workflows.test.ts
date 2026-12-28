import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inrToPaise } from '@/lib/billing/paymentAmount';
import { subscriptionDisplayPaise } from '@/lib/billing/subscriptionAmount';
import { formatPaiseAsInr } from '@/lib/billing/customerLedger';
import { mapPlanToLicenseSku, licenseTermDays } from '@/lib/licensing/skuMap';
import { evaluateLicense } from '@/lib/licensing/evaluate';
import { moduleLicenseBlocks } from '@/lib/licensing/gate';
import { readVaultModule, moduleApiAllowed } from '@/lib/platform/vaultModule';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('fail-closed claim and payments', () => {
  it('claim migration accepts pending_verification and paid', () => {
    const sql = read('supabase/migrations/20261226151000_fail_closed_claim_licenses_renewals.sql');
    expect(sql).toMatch(/pending_verification/);
    expect(sql).toMatch(/'paid'/);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment\(UUID\) TO service_role/);
  });

  it('legacy PG claim SQL accepts pending_verification', () => {
    expect(read('lib/billing/orderFulfillment.ts')).toMatch(/pending_verification/);
  });

  it('failed payment retry claim accepts payment_failed', () => {
    const sql = read('supabase/migrations/20261229070000_invoice_collection_links.sql');
    expect(sql).toMatch(/payment_failed/);
    expect(read('lib/billing/orderFulfillment.ts')).toMatch(/payment_failed/);
    expect(read('lib/billing/failedPaymentRetry.ts')).toMatch(/inrToPaise/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/usage/);
  });

  it('stripe confirm requires payment_status paid', () => {
    const src = read('app/api/payments/stripe-confirm/route.ts');
    expect(src).toMatch(/payment_status \|\| ''\) !== 'paid'/);
    expect(src).not.toMatch(/status \|\| ''\) !== 'complete'/);
  });

  it('stripe and razorpay webhooks do not ACK failed fulfillment', () => {
    const stripe = read('app/api/webhooks/stripe/route.ts');
    const razorpay = read('app/api/webhooks/razorpay/route.ts');
    expect(stripe).toMatch(/Fulfillment failed/);
    expect(stripe).toMatch(/status: 503/);
    expect(razorpay).toMatch(/payment_link.paid/);
    expect(razorpay).toMatch(/fulfillRenewalPaymentLink/);
    expect(razorpay).toMatch(/Fulfillment failed/);
  });

  it('wallet debit failure and missing service fail closed', () => {
    const src = read('lib/billing/orderFulfillment.ts');
    expect(src).toMatch(/Wallet debit failed/);
    expect(src).toMatch(/could not create a service record/);
    expect(src).toMatch(/razorpay_payment_id/);
    expect(src).toMatch(/issueLicenseForPaidOrder/);
  });

  it('zero-payable checkout only reports fulfilledImmediately after success', () => {
    const src = read('app/api/checkout/create/route.ts');
    expect(src).toMatch(/fulfilledImmediately = true/);
    expect(src).toMatch(/fulfilled.success/);
  });

  it('manual pay requires proof', () => {
    expect(read('app/api/payments/manual/route.ts')).toMatch(/Payment proof is required/);
  });

  it('refunds fall back to pay_ transaction ids and call Stripe', () => {
    const src = read('app/api/admin/route.ts');
    expect(src).toMatch(/txId.startsWith\('pay_'\)/);
    expect(src).toMatch(/createStripeRefund/);
  });
});

describe('license issuance and fail-closed gates', () => {
  it('maps all 12 paid module SKUs', () => {
    const skus = [
      'analytics-starter',
      'analytics-license-pro',
      'analytics-license-business',
      'reseller-panel-license-starter',
      'reseller-panel-license-pro',
      'reseller-panel-license-business',
      'deal-room-license-starter',
      'deal-room-license-pro',
      'deal-room-license-business',
      'vdr-coneshare-starter',
      'vdr-license-pro',
      'vdr-license-business',
    ];
    for (const sku of skus) {
      expect(mapPlanToLicenseSku(sku)?.skuId).toBe(sku);
    }
    expect(licenseTermDays('annual')).toBe(365);
    expect(mapPlanToLicenseSku('vps-standard')).toBeNull();
  });

  it('evaluateLicense treats a missing license as blocked', () => {
    expect(evaluateLicense(null).allowed).toBe(false);
    expect(evaluateLicense(null).reason).toBe('missing');
  });

  it('source gates fail closed when a license row is missing', () => {
    expect(read('lib/licensing/gate.ts')).toMatch(/if \(!loaded.license\) return true/);
    expect(read('app/api/vdr/route.ts')).toMatch(/callerModuleLicenseBlocks/);
    expect(read('app/api/v1/analytics/sites/route.ts')).toMatch(/callerModuleLicenseBlocks/);
    expect(read('app/api/deal-room/route.ts')).toMatch(/dealRoomOwnerMayAct/);
    expect(read('lib/partners/deal-room-access.ts')).toMatch(/callerModuleLicenseBlocks/);
  });

  it('portal licenses page links checkout SKUs from the registry map', () => {
    const src = read('app/(portal)/portal/licenses/page.tsx');
    expect(src).toMatch(/MODULE_LICENSE_SKUS/);
    expect(src).toMatch(/\/vaulthost\/checkout\?plan=/);
  });
});

describe('renewal amounts and subscription display', () => {
  it('converts invoice rupees to paise without the 100000 heuristic', () => {
    expect(inrToPaise(1480)).toBe(148000);
    expect(inrToPaise(250000)).toBe(25000000);
    const src = read('lib/billing/renewalPaymentLinks.ts');
    expect(src).toMatch(/inrToPaise/);
    expect(src).not.toMatch(/> 100000/);
  });

  it('displays legacy rupee subscription rows as rupees and paise rows as paise', () => {
    expect(subscriptionDisplayPaise({ amount: 1480 })).toBe(148000);
    expect(subscriptionDisplayPaise({ amount: 1480, amount_paise: 148000 })).toBe(148000);
    expect(formatPaiseAsInr(subscriptionDisplayPaise({ amount: 1480 }))).toMatch(/1,480/);
  });

  it('wallet collect extends the service before marking paid', () => {
    const src = read('lib/billing/collectInvoice.ts');
    expect(src).toMatch(/extendPaidRenewal/);
    expect(src).toMatch(/creditWalletPaise/);
  });
});

describe('NDA, VDR, git, n8n fail closed', () => {
  it('deal room GET hides documents until NDA and accept_invite requires NDA', () => {
    const src = read('app/api/deal-room/[id]/route.ts');
    expect(src).toMatch(/ndaBlocked/);
    expect(src).toMatch(/NDA acceptance is required/);
    expect(src).toMatch(/Accept the invite before adding documents/);
  });

  it('VDR exposes share redeem and NDA accept', () => {
    expect(read('app/api/vdr/share/route.ts')).toMatch(/redeemVdrShareToken/);
    expect(read('app/api/vdr/share/route.ts')).toMatch(/accept_nda/);
    expect(read('lib/modules/vdr/service.ts')).toMatch(/token_hash/);
  });

  it('git and n8n clients no longer fabricate inventory', () => {
    expect(read('lib/saas/gitea.ts')).not.toMatch(/payments-service/);
    expect(read('lib/saas/gitea.ts')).toMatch(/deleteRepo/);
    expect(read('lib/saas/n8n.ts')).not.toMatch(/exec-\$\{Date.now/);
    expect(read('lib/saas/n8n.ts')).toMatch(/n8n did not create the workflow/);
    expect(read('app/api/cloud/git/route.ts')).toMatch(/UPSTREAM_UNAVAILABLE/);
    expect(read('app/api/cloud/automation/route.ts')).toMatch(/did not delete that workflow/);
  });
});

describe('VAULT_MODULE runtime flag', () => {
  it('reads the module and refuses unrelated APIs', () => {
    expect(readVaultModule({ VAULT_MODULE: 'vdr' })).toBe('vdr');
    expect(moduleApiAllowed('/api/cloud/vps', 'vdr')).toBe(false);
    expect(moduleApiAllowed('/api/vdr', 'vdr')).toBe(true);
    expect(moduleApiAllowed('/api/health', 'analytics')).toBe(true);
  });
});

describe('moduleLicenseBlocks load path', () => {
  it('is exported for product desks', () => {
    expect(typeof moduleLicenseBlocks).toBe('function');
  });
});
