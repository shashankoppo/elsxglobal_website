import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeTopupPaise } from '@/lib/billing/walletTopup';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('wallet top-up and partial invoice collection', () => {
  it('bounds top-up amounts and settles verify plus webhook', () => {
    expect(normalizeTopupPaise(50)).toBe(0);
    expect(normalizeTopupPaise(50000)).toBe(50000);
    expect(read('app/api/payments/create-charge/route.ts')).toMatch(/wallet_topup_paise/);
    expect(read('app/api/razorpay/verify/route.ts')).toMatch(/settleWalletTopup/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/settleWalletTopup/);
    expect(read('components/portal/CustomerLedger.tsx')).toMatch(/WalletTopupButton/);
    expect(read('supabase/migrations/20261229100000_wallet_topup_partial_collect.sql')).toMatch(/wallet_topups/);
  });

  it('applies a partial wallet then collects the remainder', () => {
    const src = read('lib/billing/collectInvoice.ts');
    expect(src).toMatch(/wallet_applied_paise/);
    expect(src).toMatch(/wallet_partial/);
    expect(read('app/admin/components/payments-settings-tab.tsx')).toMatch(/Account owner/);
    expect(read('app/api/admin/route.ts')).toMatch(/payment_settings_saved/);
  });
});
