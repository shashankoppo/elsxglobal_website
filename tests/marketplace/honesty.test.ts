import { describe, expect, it } from 'vitest';
import {
  MARKETPLACE_CTA,
  MARKETPLACE_STOREFRONT,
  enableFailedMessage,
  entitlementRequiredMessage,
  maturityBadge,
} from '@/lib/marketplace/honesty';

describe('marketplace honesty copy', () => {
  it('Enable CTA stays entitlement language; download is a separate kit action', () => {
    const enableBlob = [
      MARKETPLACE_CTA.idle,
      MARKETPLACE_CTA.busy,
      MARKETPLACE_CTA.failure,
      MARKETPLACE_CTA.disable,
      MARKETPLACE_CTA.disabling,
      MARKETPLACE_CTA.disableFailure,
      MARKETPLACE_CTA.success('cdn-starter'),
      MARKETPLACE_CTA.disabled('cdn-starter'),
      MARKETPLACE_STOREFRONT.title,
      MARKETPLACE_STOREFRONT.searchPlaceholder,
      entitlementRequiredMessage('cdn-starter'),
      enableFailedMessage(),
    ].join(' ');
    expect(enableBlob.toLowerCase()).not.toMatch(/\binstall\b/);
    expect(enableBlob.toLowerCase()).not.toMatch(/\bdownload\b/);
    expect(MARKETPLACE_CTA.idle).toBe('Enable module');
    expect(MARKETPLACE_CTA.download).toBe('Download kit');
    expect(MARKETPLACE_CTA.disable).toBe('Disable');
    expect(MARKETPLACE_STOREFRONT.title).toBe('Modules');
    expect(MARKETPLACE_STOREFRONT.subtitle.toLowerCase()).toContain('entitlement');
    expect(MARKETPLACE_STOREFRONT.subtitle.toLowerCase()).toContain('download kit');
  });

  it('exposes maturity badges with honest hints', () => {
    expect(maturityBadge('ga').label).toBe('GA');
    expect(maturityBadge('beta').hint.toLowerCase()).toContain('beta');
    expect(maturityBadge('roadmap').hint.toLowerCase()).toContain('not enableable');
    expect(maturityBadge('unknown').key).toBe('beta');
  });
});
