/**
 * Payment settings resolver — admin DB (`payment_settings`) is operational SoT.
 * Coolify env keys are bootstrap fallback only when DB keys are empty.
 * Never force-enable Razorpay when admin explicitly disabled a configured row.
 */

import { createClient } from '@/lib/supabase/resilientClient';
import { type SupabaseClient } from '@supabase/supabase-js';
import { pgGetSingleRow } from '@/lib/db/pgFallback';

export type RazorpayMode = 'sandbox' | 'live';
export type CredentialSource = 'db' | 'env' | 'none';

export interface PaymentSettingsRow {
  id?: number;
  razorpay_enabled?: boolean | null;
  razorpay_key_id?: string | null;
  razorpay_key_secret?: string | null;
  razorpay_webhook_secret?: string | null;
  razorpay_mode?: string | null;
  upi_enabled?: boolean | null;
  upi_id?: string | null;
  upi_display_name?: string | null;
  custom_qr_image_url?: string | null;
  bank_transfer_enabled?: boolean | null;
  bank_details?: Record<string, unknown> | null;
  bank_account_name?: string | null;
  bank_account_number?: string | null;
  bank_ifsc?: string | null;
  bank_name?: string | null;
  stripe_enabled?: boolean | null;
  stripe_publishable_key?: string | null;
  stripe_secret_key?: string | null;
  stripe_webhook_secret?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
}

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  mode: RazorpayMode;
  enabled: boolean;
  source: CredentialSource;
  /** True when key_id prefix matches selected mode */
  modeMatchesKey: boolean;
  keyIdLast4: string;
  secretConfigured: boolean;
  webhookConfigured: boolean;
}

export interface PublicPaymentMethods {
  razorpay_enabled: boolean;
  razorpay_mode: RazorpayMode | null;
  upi_enabled: boolean;
  bank_transfer_enabled: boolean;
  upi_id: string | null;
  upi_display_name: string;
  custom_qr_image_url: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  bank_name: string | null;
  has_any_method: boolean;
  credential_source: CredentialSource;
  stripe_enabled: boolean;
  stripe_publishable_key: string | null;
}

const MASK_PLACEHOLDER = '';
const BULLET_RE = /^[•*•\u2022]+$/;

function nonEmpty(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s || s.includes('placeholder')) return '';
  return s;
}

function last4(value: string): string {
  const s = nonEmpty(value);
  if (s.length < 4) return s ? '****' : '';
  return s.slice(-4);
}

export function inferRazorpayMode(keyId: string, explicit?: string | null): RazorpayMode {
  const mode = String(explicit || '').toLowerCase();
  if (mode === 'live') return 'live';
  if (mode === 'sandbox' || mode === 'test') return 'sandbox';
  if (keyId.startsWith('rzp_live_')) return 'live';
  return 'sandbox';
}

export function modeMatchesKeyId(mode: RazorpayMode, keyId: string): boolean {
  if (!keyId) return true;
  if (mode === 'live') return keyId.startsWith('rzp_live_');
  return keyId.startsWith('rzp_test_');
}

export function validateRazorpayKeyForMode(
  keyId: string,
  mode: RazorpayMode
): { ok: true } | { ok: false; error: string } {
  const id = nonEmpty(keyId);
  if (!id) return { ok: false, error: 'Razorpay Key ID is required' };
  if (mode === 'live' && !id.startsWith('rzp_live_')) {
    return { ok: false, error: 'Live mode requires a Key ID starting with rzp_live_' };
  }
  if (mode === 'sandbox' && !id.startsWith('rzp_test_')) {
    return { ok: false, error: 'Test/sandbox mode requires a Key ID starting with rzp_test_' };
  }
  return { ok: true };
}

/** Treat empty / bullets / "__CONFIGURED__" / last4-only as "keep existing secret". */
export function isSecretPlaceholder(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value !== 'string') return true;
  const s = value.trim();
  if (!s) return true;
  if (s === '__CONFIGURED__' || s === '[configured]') return true;
  if (BULLET_RE.test(s)) return true;
  if (/^•+$/.test(s) || /^\*+$/.test(s) || /^•{4,}/.test(s)) return true;
  return false;
}

function envKeyId(): string {
  return nonEmpty(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
}

function envKeySecret(): string {
  return nonEmpty(process.env.RAZORPAY_KEY_SECRET);
}

function envWebhookSecret(): string {
  return nonEmpty(process.env.RAZORPAY_WEBHOOK_SECRET);
}

function getSupabaseAdmin(): SupabaseClient | null {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://api-gw:8000';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !serviceKey || serviceKey.includes('placeholder')) return null;
  return createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

function hasPgConnectionEnv(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PASSWORD ||
      process.env.SUPABASE_DB_URL
  );
}

export async function loadPaymentSettingsRow(): Promise<PaymentSettingsRow | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
      if (!error && data) return data as PaymentSettingsRow;
    } catch {
      /* fall through */
    }
  }
  if (!hasPgConnectionEnv()) {
    return null;
  }
  try {
    const row = await pgGetSingleRow('payment_settings', 1);
    return (row as PaymentSettingsRow) || null;
  } catch {
    return null;
  }
}

/**
 * Resolve Razorpay credentials.
 * - DB keys present → DB is SoT; respect razorpay_enabled.
 * - DB keys empty / no row → env bootstrap; enabled when env keys exist.
 */
export function resolveRazorpayCredentials(row: PaymentSettingsRow | null): RazorpayCredentials {
  const dbKeyId = nonEmpty(row?.razorpay_key_id);
  const dbKeySecret = nonEmpty(row?.razorpay_key_secret);
  const dbWebhook = nonEmpty(row?.razorpay_webhook_secret);
  const hasDbKeys = Boolean(dbKeyId && dbKeySecret);

  const eKeyId = envKeyId();
  const eKeySecret = envKeySecret();
  const eWebhook = envWebhookSecret();
  const hasEnvKeys = Boolean(eKeyId && eKeySecret);

  if (hasDbKeys) {
    const mode = inferRazorpayMode(dbKeyId, row?.razorpay_mode);
    const enabled = Boolean(row?.razorpay_enabled);
    return {
      keyId: dbKeyId,
      keySecret: dbKeySecret,
      webhookSecret: dbWebhook || eWebhook,
      mode,
      enabled,
      source: 'db',
      modeMatchesKey: modeMatchesKeyId(mode, dbKeyId),
      keyIdLast4: last4(dbKeyId),
      secretConfigured: true,
      webhookConfigured: Boolean(dbWebhook || eWebhook),
    };
  }

  if (hasEnvKeys) {
    const mode = inferRazorpayMode(eKeyId, row?.razorpay_mode);
    return {
      keyId: eKeyId,
      keySecret: eKeySecret,
      webhookSecret: eWebhook || dbWebhook,
      mode,
      enabled: true,
      source: 'env',
      modeMatchesKey: modeMatchesKeyId(mode, eKeyId),
      keyIdLast4: last4(eKeyId),
      secretConfigured: true,
      webhookConfigured: Boolean(eWebhook || dbWebhook),
    };
  }

  // Partial DB key_id only (misconfigured) — still report for admin health
  if (dbKeyId || eKeyId) {
    const keyId = dbKeyId || eKeyId;
    const mode = inferRazorpayMode(keyId, row?.razorpay_mode);
    return {
      keyId,
      keySecret: '',
      webhookSecret: dbWebhook || eWebhook,
      mode,
      enabled: false,
      source: dbKeyId ? 'db' : 'env',
      modeMatchesKey: modeMatchesKeyId(mode, keyId),
      keyIdLast4: last4(keyId),
      secretConfigured: false,
      webhookConfigured: Boolean(dbWebhook || eWebhook),
    };
  }

  return {
    keyId: '',
    keySecret: '',
    webhookSecret: dbWebhook || eWebhook,
    mode: 'sandbox',
    enabled: false,
    source: 'none',
    modeMatchesKey: true,
    keyIdLast4: '',
    secretConfigured: false,
    webhookConfigured: Boolean(dbWebhook || eWebhook),
  };
}

export async function getRazorpayCredentials(opts?: {
  /** Max wait for DB row before falling back to env (ms). Default 2000. */
  loadTimeoutMs?: number;
}): Promise<RazorpayCredentials> {
  const timeoutMs = opts?.loadTimeoutMs ?? 1500;
  let row: PaymentSettingsRow | null = null;
  try {
    row = await Promise.race([
      loadPaymentSettingsRow(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    row = null;
  }
  return resolveRazorpayCredentials(row);
}

export function buildPublicPaymentMethods(
  row: PaymentSettingsRow | null,
  creds: RazorpayCredentials
): PublicPaymentMethods {
  const bankDetails =
    row?.bank_details && typeof row.bank_details === 'object' ? row.bank_details : {};

  const upiId = nonEmpty(row?.upi_id) || null;
  const upiEnabled = Boolean(row?.upi_enabled) && Boolean(upiId);
  const bankEnabled = Boolean(row?.bank_transfer_enabled);
  const razorpayEnabled = Boolean(creds.enabled && creds.keyId && creds.keySecret);
  const stripeSecret = nonEmpty(row?.stripe_secret_key) || nonEmpty(process.env.STRIPE_SECRET_KEY);
  const stripePublishable =
    nonEmpty(row?.stripe_publishable_key) || nonEmpty(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
  const stripeEnabled =
    (Boolean(row?.stripe_enabled) || process.env.STRIPE_CHECKOUT_ENABLED === '1') &&
    stripeSecret.startsWith('sk_');

  return {
    razorpay_enabled: razorpayEnabled,
    razorpay_mode: razorpayEnabled ? creds.mode : null,
    upi_enabled: upiEnabled,
    bank_transfer_enabled: bankEnabled,
    upi_id: upiId,
    upi_display_name: nonEmpty(row?.upi_display_name) || 'ELSxGlobal',
    custom_qr_image_url: nonEmpty(row?.custom_qr_image_url) || null,
    bank_account_name:
      nonEmpty(row?.bank_account_name) || nonEmpty(bankDetails.account_name) || null,
    bank_account_number:
      nonEmpty(row?.bank_account_number) || nonEmpty(bankDetails.account_number) || null,
    bank_ifsc: nonEmpty(row?.bank_ifsc) || nonEmpty(bankDetails.ifsc) || null,
    bank_name: nonEmpty(row?.bank_name) || nonEmpty(bankDetails.bank_name) || null,
    has_any_method: razorpayEnabled || upiEnabled || bankEnabled || stripeEnabled,
    credential_source: creds.source,
    stripe_enabled: stripeEnabled,
    stripe_publishable_key: stripeEnabled ? stripePublishable || null : null,
  };
}

export async function getPublicPaymentMethods(): Promise<PublicPaymentMethods> {
  const row = await loadPaymentSettingsRow();
  const creds = resolveRazorpayCredentials(row);
  return buildPublicPaymentMethods(row, creds);
}

export interface MaskedPaymentSettings extends PaymentSettingsRow {
  razorpay_key_secret: string;
  razorpay_key_secret_configured: boolean;
  razorpay_key_secret_last4: string;
  razorpay_webhook_secret: string;
  razorpay_webhook_secret_configured: boolean;
  razorpay_webhook_secret_last4: string;
  stripe_secret_key: string;
  stripe_secret_key_configured: boolean;
  stripe_webhook_secret: string;
  stripe_webhook_secret_configured: boolean;
  _health: {
    razorpay_ready: boolean;
    credential_source: CredentialSource;
    mode_matches_key: boolean;
    webhook_configured: boolean;
    env_bootstrap_active: boolean;
  };
}

export function maskPaymentSettingsForAdmin(
  row: PaymentSettingsRow | null,
  creds?: RazorpayCredentials
): MaskedPaymentSettings {
  const r = row || {};
  const resolved = creds || resolveRazorpayCredentials(r);
  const secret = nonEmpty(r.razorpay_key_secret);
  const webhook = nonEmpty(r.razorpay_webhook_secret);
  const stripeSecret = nonEmpty(r.stripe_secret_key);
  const stripeWebhook = nonEmpty(r.stripe_webhook_secret);
  const bankDetails =
    r.bank_details && typeof r.bank_details === 'object' ? (r.bank_details as Record<string, unknown>) : {};

  return {
    ...r,
    id: 1,
    bank_details: {
      account_name: nonEmpty(r.bank_account_name) || nonEmpty(bankDetails.account_name),
      account_number: nonEmpty(r.bank_account_number) || nonEmpty(bankDetails.account_number),
      ifsc: nonEmpty(r.bank_ifsc) || nonEmpty(bankDetails.ifsc),
      bank_name: nonEmpty(r.bank_name) || nonEmpty(bankDetails.bank_name),
    },
    razorpay_key_id: nonEmpty(r.razorpay_key_id) || (resolved.source === 'env' ? resolved.keyId : ''),
    razorpay_key_secret: MASK_PLACEHOLDER,
    razorpay_key_secret_configured: Boolean(secret) || (resolved.source === 'env' && resolved.secretConfigured),
    razorpay_key_secret_last4: secret ? last4(secret) : resolved.source === 'env' ? resolved.keyIdLast4 : '',
    razorpay_webhook_secret: MASK_PLACEHOLDER,
    razorpay_webhook_secret_configured: Boolean(webhook) || resolved.webhookConfigured,
    razorpay_webhook_secret_last4: webhook ? last4(webhook) : '',
    stripe_secret_key: MASK_PLACEHOLDER,
    stripe_secret_key_configured: Boolean(stripeSecret),
    stripe_webhook_secret: MASK_PLACEHOLDER,
    stripe_webhook_secret_configured: Boolean(stripeWebhook),
    razorpay_mode: resolved.mode,
    _health: {
      razorpay_ready: Boolean(resolved.enabled && resolved.keyId && resolved.keySecret),
      credential_source: resolved.source,
      mode_matches_key: resolved.modeMatchesKey,
      webhook_configured: resolved.webhookConfigured,
      env_bootstrap_active: resolved.source === 'env',
    },
  };
}

/**
 * Merge admin save payload with existing row so blank/masked secrets are preserved.
 */
export function mergePaymentSettingsForSave(
  existing: PaymentSettingsRow | null,
  incoming: Record<string, unknown>
): { row: PaymentSettingsRow; error?: string } {
  const prev = existing || { id: 1 };
  const next: PaymentSettingsRow = { ...prev, ...incoming, id: 1 };

  // Strip client-only health/mask fields
  delete next.razorpay_key_secret_configured;
  delete next.razorpay_key_secret_last4;
  delete next.razorpay_webhook_secret_configured;
  delete next.razorpay_webhook_secret_last4;
  delete next.stripe_secret_key_configured;
  delete next.stripe_webhook_secret_configured;
  delete next._health;

  if (isSecretPlaceholder(incoming.razorpay_key_secret)) {
    next.razorpay_key_secret = nonEmpty(prev.razorpay_key_secret) || '';
  }
  if (isSecretPlaceholder(incoming.razorpay_webhook_secret)) {
    next.razorpay_webhook_secret = nonEmpty(prev.razorpay_webhook_secret) || '';
  }
  if (isSecretPlaceholder(incoming.stripe_secret_key)) {
    next.stripe_secret_key = nonEmpty(prev.stripe_secret_key) || '';
  }
  if (isSecretPlaceholder(incoming.stripe_webhook_secret)) {
    next.stripe_webhook_secret = nonEmpty(prev.stripe_webhook_secret) || '';
  }

  const mode = inferRazorpayMode(
    nonEmpty(next.razorpay_key_id),
    typeof next.razorpay_mode === 'string' ? next.razorpay_mode : 'sandbox'
  );
  next.razorpay_mode = mode;

  // Stripe MoR: allow enable only when a secret key is present (INR PaymentIntent path).
  const stripeSecret = nonEmpty(next.stripe_secret_key);
  if (next.stripe_enabled && !stripeSecret.startsWith('sk_')) {
    return {
      row: next,
      error: 'Stripe cannot be enabled without a sk_ secret key.',
    };
  }
  next.stripe_mode = next.stripe_enabled ? 'live_multi_currency' : 'disabled';

  if (next.razorpay_enabled && nonEmpty(next.razorpay_key_id)) {
    const check = validateRazorpayKeyForMode(nonEmpty(next.razorpay_key_id), mode);
    if (!check.ok) return { row: next, error: check.error };
  }

  if (next.razorpay_enabled && !nonEmpty(next.razorpay_key_id)) {
    return { row: next, error: 'Enable Razorpay requires a Key ID (or leave disabled)' };
  }
  if (next.razorpay_enabled && !nonEmpty(next.razorpay_key_secret) && !envKeySecret()) {
    return {
      row: next,
      error: 'Enable Razorpay requires a Key Secret (enter once; left blank keeps existing)',
    };
  }

  const incomingBank =
    incoming.bank_details && typeof incoming.bank_details === 'object'
      ? (incoming.bank_details as Record<string, unknown>)
      : null;
  const prevBank =
    prev.bank_details && typeof prev.bank_details === 'object' ? (prev.bank_details as Record<string, unknown>) : {};
  const accountName = incomingBank
    ? nonEmpty(incoming.bank_account_name) || nonEmpty(incomingBank.account_name)
    : nonEmpty(incoming.bank_account_name) || nonEmpty(prev.bank_account_name) || nonEmpty(prevBank.account_name);
  const accountNumber = incomingBank
    ? nonEmpty(incoming.bank_account_number) || nonEmpty(incomingBank.account_number)
    : nonEmpty(incoming.bank_account_number) || nonEmpty(prev.bank_account_number) || nonEmpty(prevBank.account_number);
  const ifsc = incomingBank
    ? nonEmpty(incoming.bank_ifsc) || nonEmpty(incomingBank.ifsc)
    : nonEmpty(incoming.bank_ifsc) || nonEmpty(prev.bank_ifsc) || nonEmpty(prevBank.ifsc);
  const bankName = incomingBank
    ? nonEmpty(incoming.bank_name) || nonEmpty(incomingBank.bank_name)
    : nonEmpty(incoming.bank_name) || nonEmpty(prev.bank_name) || nonEmpty(prevBank.bank_name);
  next.bank_account_name = accountName;
  next.bank_account_number = accountNumber;
  next.bank_ifsc = ifsc;
  next.bank_name = bankName;
  next.bank_details = {
    account_name: accountName,
    account_number: accountNumber,
    ifsc,
    bank_name: bankName,
  };

  if (next.upi_enabled && !nonEmpty(next.upi_id)) {
    return { row: next, error: 'UPI is enabled but the UPI ID is empty' };
  }
  if (next.bank_transfer_enabled && (!accountName || !accountNumber || !ifsc)) {
    return { row: next, error: 'Bank transfer needs account name, account number, and IFSC' };
  }
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(ifsc)) {
    return { row: next, error: 'IFSC must be 11 characters, for example UTIB0000001' };
  }

  return { row: next };
}
