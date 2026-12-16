/** Pluggable payment provider interface — Razorpay primary, Stripe MoR optional. */

export type PaymentProviderId = 'razorpay' | 'stripe' | 'upi' | 'bank';

export interface CreateChargeInput {
  orderId: string;
  amountPaise: number;
  currency?: 'INR';
  receipt?: string;
  customerEmail?: string | null;
  customerId?: string | null;
  metadata?: Record<string, string>;
}

export interface CreateChargeResult {
  provider: PaymentProviderId;
  /** Provider-native charge / order / intent id */
  externalId: string;
  amountPaise: number;
  currency: 'INR';
  /** Client payload for checkout UI */
  client: Record<string, unknown>;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  displayName: string;
  /** Settlement currency — VaultHost forces INR */
  settlementCurrency: 'INR';
  isAvailable(): Promise<boolean>;
  createCharge(input: CreateChargeInput): Promise<CreateChargeResult>;
}
