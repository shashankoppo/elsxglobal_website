/** Pluggable payment provider interface — Razorpay INR, Stripe multi-currency. */

export type PaymentProviderId = 'razorpay' | 'stripe' | 'upi' | 'bank';

export interface CreateChargeInput {
  orderId: string;
  amountPaise: number;
  /** Charge currency. Razorpay stays INR. Stripe uses the buyer charge currency. */
  currency?: string;
  /** Stripe amount in the charge currency's minor units. */
  amountMinor?: number;
  receipt?: string;
  customerEmail?: string | null;
  customerId?: string | null;
  metadata?: Record<string, string>;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CreateChargeResult {
  provider: PaymentProviderId;
  /** Provider-native charge / order / intent id */
  externalId: string;
  amountPaise: number;
  currency: string;
  amountMinor?: number;
  /** Client payload for checkout UI */
  client: Record<string, unknown>;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  displayName: string;
  /** Books / Razorpay settlement currency. Stripe may charge another currency. */
  settlementCurrency: string;
  isAvailable(): Promise<boolean>;
  createCharge(input: CreateChargeInput): Promise<CreateChargeResult>;
}
