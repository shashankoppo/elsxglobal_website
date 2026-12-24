import { describe, expect, it } from 'vitest';
import { evaluateLicense, licenseAllowsFeature } from '@/lib/licensing/evaluate';
import { resellerPanelTier } from '@/lib/licensing/tiers';
import { getPlan } from '@/lib/platform/plan-registry';
import { PRODUCT_CONTRACTS, getProductContract } from '@vaulthost/contracts';
import fs from 'fs';
import path from 'path';

describe('reseller panel license kernel', () => {
  it('allows an unexpired active license', () => {
    const evaluation = evaluateLicense({
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: 'r1',
      tier: 'starter',
      status: 'active',
      expiresAt: '2027-12-25T00:00:00.000Z',
    }, new Date('2026-12-25T00:00:00.000Z'));
    expect(evaluation.allowed).toBe(true);
    expect(evaluation.status).toBe('active');
    expect(licenseAllowsFeature(evaluation, 'storefront')).toBe(true);
    expect(licenseAllowsFeature(evaluation, 'webhooks')).toBe(false);
  });

  it('keeps grace access for seven days after expiry', () => {
    const evaluation = evaluateLicense({
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: 'r1',
      tier: 'pro',
      status: 'active',
      expiresAt: '2026-12-20T00:00:00.000Z',
    }, new Date('2026-12-25T00:00:00.000Z'));
    expect(evaluation.allowed).toBe(true);
    expect(evaluation.status).toBe('grace');
    expect(licenseAllowsFeature(evaluation, 'webhooks')).toBe(true);
  });

  it('blocks after grace ends', () => {
    const evaluation = evaluateLicense({
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: 'r1',
      tier: 'starter',
      status: 'active',
      expiresAt: '2026-12-01T00:00:00.000Z',
    }, new Date('2026-12-25T00:00:00.000Z'));
    expect(evaluation.allowed).toBe(false);
    expect(evaluation.reason).toBe('expired');
  });

  it('blocks suspended licenses even before expiry', () => {
    const evaluation = evaluateLicense({
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: 'r1',
      tier: 'business',
      status: 'suspended',
      expiresAt: '2027-12-25T00:00:00.000Z',
    }, new Date('2026-12-25T00:00:00.000Z'));
    expect(evaluation.allowed).toBe(false);
    expect(evaluation.reason).toBe('suspended');
  });

  it('maps size tiers to customer seats and license SKUs', () => {
    expect(resellerPanelTier('starter').maxCustomers).toBe(25);
    expect(resellerPanelTier('pro').skuId).toBe('reseller-panel-license-pro');
    expect(resellerPanelTier('business').features.dedicated_instance).toBe(true);
    expect(getPlan('reseller-panel-license-starter')?.price_monthly_paise).toBe(499900);
    expect(getPlan('reseller-panel-license-pro')?.category).toBe('reseller');
    expect(getPlan('reseller-panel-license-business')?.price_monthly_paise).toBe(2499900);
  });
});

describe('product contracts and v1 decoupling', () => {
  it('defines a sellable contract for every registered product', () => {
    expect(PRODUCT_CONTRACTS.length).toBeGreaterThanOrEqual(20);
    for (const product of PRODUCT_CONTRACTS) {
      expect(product.licenseSkuPrefix.startsWith('lic-')).toBe(true);
      expect(product.meterProduct.length).toBeGreaterThan(0);
    }
    expect(getProductContract('analytics')?.firstPartyReplacementFor).toBe('mixpanel');
    expect(getProductContract('vdr')?.firstPartyReplacementFor).toBe('coneshare');
    expect(getProductContract('reseller_panel')?.dedicatedInstance).toBe(true);
  });

  it('keeps the v1 gateway off Next.js cloud route modules', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'app/api/v1/[...path]/route.ts'),
      'utf8'
    );
    expect(source).not.toMatch(/@\/app\/api\/cloud\//);
    expect(source).toMatch(/@\/lib\/cloud\/http\/dns/);
    expect(source).toMatch(/@\/lib\/cloud\/http\/queues/);
  });
});
