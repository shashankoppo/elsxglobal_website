import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('billing desk UI completeness', () => {
  it('keeps overview, orders, wallet, subscriptions, and payment return desks', () => {
    expect(read('app/(portal)/portal/billing/page.tsx')).toMatch(/Amount due/);
    expect(read('app/(portal)/portal/billing/page.tsx')).toMatch(/useBillingSnapshot/);
    expect(read('app/(portal)/portal/billing/orders/page.tsx')).toMatch(/PayOrderButton/);
    expect(read('app/(portal)/portal/billing/wallet/page.tsx')).toMatch(/WalletTopupButton/);
    expect(read('app/(portal)/portal/billing/subscriptions/page.tsx')).toMatch(/auto-renew/);
    expect(read('app/(portal)/portal/billing/return/page.tsx')).toMatch(/never treats a query string as proof of payment/);
    expect(read('app/(portal)/portal/billing/BillingDeskTabs.tsx')).toMatch(/Payment return/);
  });

  it('covers invoices, credit notes, quotes, and usage charges with empty and error states', () => {
    expect(read('app/(portal)/portal/invoice/page.tsx')).toMatch(/No invoices stored/);
    expect(read('app/(portal)/portal/invoice/[id]/page.tsx')).toMatch(/Amount due/);
    expect(read('app/(portal)/portal/credit-notes/page.tsx')).toMatch(/No credit notes on this account/);
    expect(read('app/(portal)/portal/credit-notes/[id]/page.tsx')).toMatch(/Credit note not found/);
    expect(read('app/(portal)/portal/quotes/page.tsx')).toMatch(/No quotes yet/);
    expect(read('app/(portal)/portal/quotes/[id]/page.tsx')).toMatch(/Pay this quote/);
    expect(read('app/(portal)/portal/usage/page.tsx')).toMatch(/No metered usage in this window/);
    expect(read('app/api/cloud/billing/route.ts')).toMatch(/snapshot/);
    expect(read('app/api/cloud/billing/route.ts')).toMatch(/getUser\(\)/);
  });

  it('sends payment-link returns to the billing return desk', () => {
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/\/portal\/billing\/return\?payment=returned/);
    expect(read('lib/billing/failedPaymentRetry.ts')).toMatch(/\/portal\/billing\/return\?payment=returned/);
    expect(read('lib/billing/orderFulfillment.ts')).toMatch(/claim_order_for_fulfillment/);
  });
});
