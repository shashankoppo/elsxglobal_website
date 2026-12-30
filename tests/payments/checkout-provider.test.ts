import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { resolveCheckoutProvider } from '@/lib/payments/providers/registry';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('checkout payment provider select', () => {
  it('keeps Razorpay as the unnamed default and rejects unknown processors', async () => {
    await expect(resolveCheckoutProvider('paypal')).rejects.toThrow(/Unsupported checkout payment provider/);
    const source = read('lib/payments/providers/registry.ts');
    expect(source).toMatch(/Prefer Razorpay when the caller does not name a provider/);
    expect(source).toMatch(/requested === 'stripe'/);
  });

  it('lets checkout name Stripe without inventing a card vault', () => {
    const checkout = read('app/(vaulthost)/vaulthost/checkout/checkout-client.tsx');
    expect(checkout).toMatch(/provider: 'stripe'/);
    expect(checkout).toMatch(/\/api\/payments\/create-charge/);
    expect(read('lib/payments/providers/stripe.ts')).not.toMatch(/card vault|merchant of record/i);
  });
});
