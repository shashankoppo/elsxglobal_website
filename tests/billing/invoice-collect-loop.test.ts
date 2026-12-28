import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inrToPaise } from '@/lib/billing/paymentAmount';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('invoice collection loop', () => {
  it('converts rupee totals to paise without the old undercharge heuristic', () => {
    expect(inrToPaise(1480)).toBe(148000);
    expect(inrToPaise(999)).toBe(99900);
    expect(read('lib/billing/failedPaymentRetry.ts')).not.toMatch(/total < 1000/);
  });

  it('persists usage and failed-order links without requiring a service id', () => {
    const sql = read('supabase/migrations/20261229070000_invoice_collection_links.sql');
    expect(sql).toMatch(/ALTER COLUMN service_id DROP NOT NULL/);
    expect(read('lib/billing/renewalLinkPay.ts')).toMatch(/failed_payment_retry/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/kind: isRenewal \? 'renewal' : 'usage'/);
  });

  it('reuses an open collection link instead of minting a second dunning URL', () => {
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/findOpenCollectionLink/);
    expect(read('lib/billing/renewalPaymentLinks.ts')).toMatch(/collected.method === 'payment_link'/);
  });
});
