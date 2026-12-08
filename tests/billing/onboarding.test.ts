import { describe, expect, it } from 'vitest';
import { NEW_CUSTOMER_PAUSE_MESSAGE, newCustomerPurchaseBlock } from '@/lib/billing/onboarding';

function admin(settings: { open?: boolean } | null, prior: boolean) {
  return {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        in() {
          return this;
        },
        limit() {
          return this;
        },
        maybeSingle: async () => ({
          data: table === 'site_settings' && settings ? { new_customer_purchases_open: settings.open !== false } : null,
        }),
        then(resolve: (v: unknown) => void) {
          resolve({ data: prior ? [{ id: 'o1' }] : [] });
        },
      };
    },
  };
}

describe('new customer purchase pause', () => {
  it('allows checkout when onboarding is open', async () => {
    const message = await newCustomerPurchaseBlock(admin({ open: true }, false) as never, 'u1');
    expect(message).toBeNull();
  });

  it('blocks a first purchase when onboarding is closed', async () => {
    const message = await newCustomerPurchaseBlock(admin({ open: false }, false) as never, 'u1');
    expect(message).toBe(NEW_CUSTOMER_PAUSE_MESSAGE);
  });

  it('still allows a customer who already paid', async () => {
    const message = await newCustomerPurchaseBlock(admin({ open: false }, true) as never, 'u1');
    expect(message).toBeNull();
  });
});
