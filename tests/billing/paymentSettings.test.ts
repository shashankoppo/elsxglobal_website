import { describe, expect, it, afterEach } from 'vitest';
import {
  buildPublicPaymentMethods,
  isSecretPlaceholder,
  mergePaymentSettingsForSave,
  resolveRazorpayCredentials,
  validateRazorpayKeyForMode,
} from '@/lib/billing/paymentSettings';

describe('paymentSettings resolver', () => {
  const prev = {
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    NEXT_PUBLIC_RAZORPAY_KEY_ID: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  };

  afterEach(() => {
    process.env.RAZORPAY_KEY_ID = prev.RAZORPAY_KEY_ID;
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = prev.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = prev.RAZORPAY_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = prev.RAZORPAY_WEBHOOK_SECRET;
  });

  it('prefers DB keys and respects razorpay_enabled=false', () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_live_ENVFALLBACK';
    process.env.RAZORPAY_KEY_SECRET = 'env_secret';
    const creds = resolveRazorpayCredentials({
      razorpay_enabled: false,
      razorpay_key_id: 'rzp_test_ADMINKEY',
      razorpay_key_secret: 'admin_secret',
      razorpay_mode: 'sandbox',
    });
    expect(creds.source).toBe('db');
    expect(creds.keyId).toBe('rzp_test_ADMINKEY');
    expect(creds.enabled).toBe(false);
    const methods = buildPublicPaymentMethods(
      {
        razorpay_enabled: false,
        razorpay_key_id: 'rzp_test_ADMINKEY',
        razorpay_key_secret: 'admin_secret',
      },
      creds
    );
    expect(methods.razorpay_enabled).toBe(false);
  });

  it('falls back to env only when DB keys empty', () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_live_ENVONLY';
    process.env.RAZORPAY_KEY_SECRET = 'env_secret';
    const creds = resolveRazorpayCredentials({
      razorpay_enabled: false,
      razorpay_key_id: '',
      razorpay_key_secret: '',
    });
    expect(creds.source).toBe('env');
    expect(creds.enabled).toBe(true);
    expect(creds.keyId).toBe('rzp_live_ENVONLY');
  });

  it('validates key prefix vs mode', () => {
    expect(validateRazorpayKeyForMode('rzp_test_abc', 'sandbox').ok).toBe(true);
    expect(validateRazorpayKeyForMode('rzp_live_abc', 'live').ok).toBe(true);
    expect(validateRazorpayKeyForMode('rzp_test_abc', 'live').ok).toBe(false);
    expect(validateRazorpayKeyForMode('rzp_live_abc', 'sandbox').ok).toBe(false);
  });

  it('preserves secrets when save sends blank/masked values', () => {
    expect(isSecretPlaceholder('')).toBe(true);
    expect(isSecretPlaceholder('••••••••')).toBe(true);
    const { row, error } = mergePaymentSettingsForSave(
      {
        razorpay_enabled: true,
        razorpay_key_id: 'rzp_test_EXISTING',
        razorpay_key_secret: 'keep_me',
        razorpay_webhook_secret: 'whsec_keep',
        razorpay_mode: 'sandbox',
      },
      {
        razorpay_enabled: true,
        razorpay_key_id: 'rzp_test_EXISTING',
        razorpay_key_secret: '',
        razorpay_webhook_secret: '',
        razorpay_mode: 'sandbox',
        upi_enabled: true,
        upi_id: 'biz@upi',
      }
    );
    expect(error).toBeUndefined();
    expect(row.razorpay_key_secret).toBe('keep_me');
    expect(row.razorpay_webhook_secret).toBe('whsec_keep');
    expect(row.upi_id).toBe('biz@upi');
  });

  it('rejects live mode with test key on save', () => {
    const { error } = mergePaymentSettingsForSave(null, {
      razorpay_enabled: true,
      razorpay_key_id: 'rzp_test_WRONG',
      razorpay_key_secret: 'secret',
      razorpay_mode: 'live',
    });
    expect(error).toMatch(/rzp_live_/);
  });
});
