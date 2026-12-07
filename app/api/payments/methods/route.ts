export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { pgGetSingleRow } from '@/lib/db/pgFallback';

/**
 * Public payment methods for checkout.
 * Never exposes secrets. Enables Razorpay when DB flag is on OR env keys exist
 * so checkout is not stuck with a disabled Pay button.
 */
export async function GET() {
  try {
    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY;

    let settings: Record<string, unknown> | null = null;

    if (supabaseUrl && serviceKey) {
      const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
      try {
        const { data } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
        if (data) settings = data as Record<string, unknown>;
      } catch {
        /* fall through */
      }
    }

    if (!settings) {
      settings = (await pgGetSingleRow('payment_settings', 1).catch(() => null)) as Record<
        string,
        unknown
      > | null;
    }

    if (!settings && supabaseUrl && anonKey) {
      const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
      try {
        const { data } = await anon.from('public_payment_settings').select('*').maybeSingle();
        if (data) settings = data as Record<string, unknown>;
      } catch {
        /* empty */
      }
    }

    const envKeyId =
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
      process.env.RAZORPAY_KEY_ID ||
      '';
    const envKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const dbKeyId = String(settings?.razorpay_key_id || '');
    const dbEnabled = Boolean(settings?.razorpay_enabled);
    const keyId = dbKeyId || envKeyId;
    // Offer Razorpay when admin enabled it OR when deploy has Razorpay keys (env or DB).
    const razorpayEnabled = Boolean(keyId) && (dbEnabled || Boolean(envKeyId || envKeySecret || dbKeyId));

    const bankDetails =
      settings?.bank_details && typeof settings.bank_details === 'object'
        ? (settings.bank_details as Record<string, unknown>)
        : {};

    const upiEnabled = Boolean(settings?.upi_enabled) && Boolean(settings?.upi_id);
    const bankEnabled = Boolean(settings?.bank_transfer_enabled);

    return NextResponse.json({
      razorpay_enabled: razorpayEnabled,
      upi_enabled: upiEnabled,
      bank_transfer_enabled: bankEnabled,
      upi_id: settings?.upi_id || null,
      upi_display_name: settings?.upi_display_name || 'ELSxGlobal',
      custom_qr_image_url: settings?.custom_qr_image_url || null,
      bank_account_name: settings?.bank_account_name || bankDetails.account_name || null,
      bank_account_number: settings?.bank_account_number || bankDetails.account_number || null,
      bank_ifsc: settings?.bank_ifsc || bankDetails.ifsc || null,
      bank_name: settings?.bank_name || bankDetails.bank_name || null,
      has_any_method: razorpayEnabled || upiEnabled || bankEnabled,
    });
  } catch (e: any) {
    console.error('[payments/methods]', e?.message || e);
    const envKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || '';
    return NextResponse.json({
      razorpay_enabled: Boolean(envKeyId),
      upi_enabled: false,
      bank_transfer_enabled: false,
      has_any_method: Boolean(envKeyId),
    });
  }
}
