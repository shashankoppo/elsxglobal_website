export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getPublicPaymentMethods } from '@/lib/billing/paymentSettings';

/**
 * Public payment methods for checkout.
 * Never exposes secrets. Prefers admin `payment_settings`; env keys only as bootstrap.
 */
export async function GET() {
  try {
    const methods = await getPublicPaymentMethods();
    return NextResponse.json(methods);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[payments/methods]', msg);
    const envKeyId =
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || '';
    const hasEnv = Boolean(envKeyId && process.env.RAZORPAY_KEY_SECRET);
    return NextResponse.json({
      razorpay_enabled: hasEnv,
      razorpay_mode: envKeyId.startsWith('rzp_live_') ? 'live' : 'sandbox',
      upi_enabled: false,
      bank_transfer_enabled: false,
      upi_id: null,
      upi_display_name: 'ELSxGlobal',
      custom_qr_image_url: null,
      bank_account_name: null,
      bank_account_number: null,
      bank_ifsc: null,
      bank_name: null,
      has_any_method: hasEnv,
      credential_source: hasEnv ? 'env' : 'none',
      stripe_enabled: false,
      stripe_publishable_key: null,
    });
  }
}
