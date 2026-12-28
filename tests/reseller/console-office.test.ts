import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  RESELLER_CONSOLE_NAV,
  RESELLER_CONSOLE_TABS,
  isResellerConsoleTab,
  resellerOfficeHref,
} from '@/lib/modules/reseller/console-nav';
import {
  classifyResellerConsoleResponse,
  newResellerIdempotencyKey,
  readResellerApiError,
} from '@/lib/modules/reseller/console-session';
import { formatInrFromPaise, presentResellerCommerce } from '@/lib/modules/reseller/tax-presentation';
import type { ResellerAccount } from '@/lib/modules/reseller/types';

const ACCOUNT: ResellerAccount = {
  id: 'r1',
  user_id: 'u1',
  company_name: 'Acme Hosting',
  margin_percent: 12,
  credit_limit_paise: 100000,
  credit_used_paise: 0,
  commission_payable_paise: 0,
  balance_paise: 0,
  status: 'active',
  jurisdiction: 'IN',
  gst_number: '27AAAAA0000A1Z5',
  tax_id: '27AAAAA0000A1Z5',
  settlement_mode: 'commission_payout',
  allow_commission_offset: false,
};

describe('reseller office information architecture', () => {
  it('covers the dedicated desks without inventing extra tabs', () => {
    const tabs = RESELLER_CONSOLE_TABS.map((item) => item.tab);
    expect(tabs).toEqual([
      'overview',
      'customers',
      'orders',
      'services',
      'catalog',
      'storefront',
      'website',
      'ledger',
      'brand',
      'keys',
      'webhooks',
      'modules',
      'downloads',
      'sync',
      'audit',
      'docs',
    ]);
    expect(RESELLER_CONSOLE_NAV.map((group) => group.id)).toEqual([
      'operate',
      'commerce',
      'channel',
      'platform',
    ]);
    expect(isResellerConsoleTab('ledger')).toBe(true);
    expect(isResellerConsoleTab('fleet')).toBe(false);
    expect(resellerOfficeHref('overview')).toBe('/reseller/');
    expect(resellerOfficeHref('keys')).toBe('/reseller/?tab=keys');
  });

  it('ships a customer invite accept page', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../../app/(portal)/portal/reseller-invite/page.tsx'),
      'utf8'
    );
    expect(src).toMatch(/accept_invite/);
    expect(src).toMatch(/preview_invite/);
  });
});

describe('reseller console session gates', () => {
  it('maps 401 to unauthorized and missing reseller to not_reseller', () => {
    expect(classifyResellerConsoleResponse({ status: 401, body: { error: 'Unauthorized' } }).gate).toBe(
      'unauthorized'
    );
    expect(classifyResellerConsoleResponse({ status: 200, body: { reseller: null } }).gate).toBe('not_reseller');
    expect(classifyResellerConsoleResponse({ status: 500, body: { error: 'Unexpected error' } }).gate).toBe('error');
  });

  it('treats inactive reseller rows as blocked and active rows as ready', () => {
    const blocked = classifyResellerConsoleResponse({
      status: 200,
      body: { reseller: { ...ACCOUNT, status: 'suspended' }, blocked: true },
    });
    expect(blocked.gate).toBe('blocked');
    expect(blocked.snapshot?.blocked).toBe(true);

    const ready = classifyResellerConsoleResponse({
      status: 200,
      body: { reseller: ACCOUNT, customers: [], orders: [] },
    });
    expect(ready.gate).toBe('ready');
    expect(ready.snapshot?.reseller?.company_name).toBe('Acme Hosting');
  });

  it('keeps keysAllowed on the office snapshot so the Keys tab can lock', () => {
    const locked = classifyResellerConsoleResponse({
      status: 200,
      body: { reseller: ACCOUNT, keysAllowed: false },
    });
    expect(locked.snapshot?.keysAllowed).toBe(false);
    const open = classifyResellerConsoleResponse({
      status: 200,
      body: { reseller: ACCOUNT, keysAllowed: true },
    });
    expect(open.snapshot?.keysAllowed).toBe(true);
  });

  it('keeps the stored website config on the office snapshot', () => {
    const ready = classifyResellerConsoleResponse({
      status: 200,
      body: {
        reseller: ACCOUNT,
        site: {
          config: {
            published: true,
            template: 'console',
            heroHeadline: 'evo',
            heroBody: 'Managed hosting',
            ctaLabel: 'View plans',
            showCatalog: true,
            showSupport: true,
            hidePlatformBrand: false,
            nav: [],
            featureCards: [],
            footerNote: 'Checkout stays on VaultHost.',
          },
          domain: { customDomain: null, domainStatus: 'none', cnameTarget: '', txtHost: null, txtValue: null, note: '' },
        },
      },
    });
    expect(ready.snapshot?.site?.config.heroHeadline).toBe('evo');
  });

  it('mints Idempotency-Key values in the 8–128 character window', () => {
    const key = newResellerIdempotencyKey();
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(128);
  });

  it('surfaces DomainError detail and HTML failures instead of Request failed', () => {
    expect(readResellerApiError(400, JSON.stringify({ detail: 'That storefront slug is reserved' }))).toBe(
      'That storefront slug is reserved'
    );
    expect(readResellerApiError(401, JSON.stringify({ error: 'Unauthorized' }))).toBe('Sign in again to continue.');
    expect(readResellerApiError(502, '<html>bad gateway</html>')).toMatch(/HTTP 502/);
  });
});

describe('reseller commerce presentation', () => {
  it('keeps India settlement on INR + GSTIN and lists honest limits', () => {
    const commerce = presentResellerCommerce(ACCOUNT);
    expect(commerce.settlementCurrency).toBe('INR');
    expect(commerce.indiaGst).toBe(true);
    expect(commerce.taxIdentityLabel).toBe('GSTIN');
    expect(commerce.taxIdentity).toBe('27AAAAA0000A1Z5');
    expect(commerce.limits.join(' ')).toMatch(/Multi-currency/);
    expect(commerce.limits.join(' ')).toMatch(/Automatic bank transfer is not shipped/);
    expect(commerce.limits.join(' ')).toMatch(/buyer billing country tax profile/);
    expect(commerce.invoiceNote).toMatch(/buyer billing country tax profile/);
    expect(commerce.invoiceNote).not.toMatch(/India invoices use GST 18%/);
    expect(commerce.gstRate).toBe(0);
    expect(formatInrFromPaise(148000)).toMatch(/1,480/);
  });

  it('wires remaining office gaps to live paths', () => {
    const consoleSrc = fs.readFileSync(path.resolve(__dirname, '../../components/reseller/ResellerConsole.tsx'), 'utf8');
    const siteSrc = fs.readFileSync(path.resolve(__dirname, '../../components/reseller/ResellerWebsiteDesk.tsx'), 'utf8');
    const keysSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/modules/reseller/keys.ts'), 'utf8');
    const serviceSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/modules/reseller/service.ts'), 'utf8');
    const orderSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/modules/reseller/createOrder.ts'), 'utf8');
    expect(consoleSrc).toMatch(/orderLocation/);
    expect(consoleSrc).toMatch(/orderOs/);
    expect(consoleSrc).toMatch(/downloadsError/);
    expect(consoleSrc).toMatch(/Revoke the invite/);
    expect(siteSrc).toMatch(/Site navigation/);
    expect(keysSrc).toMatch(/maxApiKeys/);
    expect(serviceSrc).toMatch(/assertResellerCustomerCapacity/);
    expect(orderSrc).toMatch(/notifyResellerById/);
  });

  it('does not invent foreign VAT remittance for a non-India jurisdiction', () => {
    const commerce = presentResellerCommerce({
      jurisdiction: 'AE',
      gst_number: null,
      tax_id: 'TRN12345',
    });
    expect(commerce.indiaGst).toBe(false);
    expect(commerce.taxIdentityLabel).toBe('Local tax identity');
    expect(commerce.taxIdentity).toBe('TRN12345');
    expect(commerce.invoiceNote).toMatch(/INR/);
    expect(commerce.invoiceNote).toMatch(/buyer billing country tax profile/);
    expect(commerce.invoiceNote).not.toMatch(/Export of services — 0% GST on invoice/);
    expect(commerce.limits.join(' ')).toMatch(/Automated foreign remittance is not shipped/);
  });
});
