import { describe, expect, it } from 'vitest';
import {
  accentInk,
  checkoutHrefWithCycle,
  presentStorefrontFeature,
  storefrontFamilyLabel,
} from '@/lib/modules/reseller/storefront-present';

describe('reseller storefront presentation', () => {
  it('labels catalog figures without dropping the honesty marker', () => {
    expect(presentStorefrontFeature('1 website catalog label')).toBe('1 website · catalog figure');
    expect(storefrontFamilyLabel('shared_hosting')).toBe('Shared hosting');
  });

  it('keeps checkout on VaultHost and appends the billing cycle', () => {
    expect(checkoutHrefWithCycle('/vaulthost/checkout/?plan=vps-nano&reseller=acme', 'annual')).toBe(
      '/vaulthost/checkout/?plan=vps-nano&reseller=acme&billing=annual'
    );
    expect(accentInk('#38bdf8')).toBe('#ffffff');
    expect(accentInk('#f8fafc')).toBe('#041018');
  });
});
