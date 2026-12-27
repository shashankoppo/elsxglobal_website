/**
 * License persistence. Uses the caller's admin client.
 * Missing table (pre-migration) returns null so older deploys keep working.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { LicenseRecord } from './evaluate';
import { resellerPanelTier } from './tiers';
import { productLicenseTier } from './products';
import { addDaysIso, LICENSE_GRACE_DAYS } from './evaluate';

const LICENSE_SELECT =
  'id, product_id, holder_type, holder_id, tier, status, issued_at, expires_at, grace_until, seats, feature_flags, white_label_enabled, white_label_domain, hide_platform_brand';

function mapRow(row: Record<string, unknown> | null): LicenseRecord | null {
  if (!row) return null;
  return {
    id: String(row.id),
    productId: String(row.product_id),
    holderType: String(row.holder_type),
    holderId: String(row.holder_id),
    tier: String(row.tier || 'starter'),
    status: String(row.status || 'active'),
    issuedAt: row.issued_at ? String(row.issued_at) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    graceUntil: row.grace_until ? String(row.grace_until) : null,
    seats: typeof row.seats === 'number' ? row.seats : Number(row.seats || 0),
    featureFlags: (row.feature_flags as Record<string, boolean> | null) ?? null,
    whiteLabelEnabled: Boolean(row.white_label_enabled),
    whiteLabelDomain: row.white_label_domain ? String(row.white_label_domain) : null,
    hidePlatformBrand: Boolean(row.hide_platform_brand),
  };
}

export async function getLicenseForHolder(
  admin: SupabaseClient,
  opts: { productId: string; holderType: string; holderId: string }
): Promise<{ license: LicenseRecord | null; tableReady: boolean }> {
  const { data, error } = await admin
    .from('module_licenses')
    .select(LICENSE_SELECT)
    .eq('product_id', opts.productId)
    .eq('holder_type', opts.holderType)
    .eq('holder_id', opts.holderId)
    .maybeSingle();
  if (error) {
    const missing = /module_licenses|schema cache|does not exist/i.test(error.message || '');
    return { license: null, tableReady: missing ? false : true };
  }
  return { license: mapRow((data as Record<string, unknown> | null) ?? null), tableReady: true };
}

export async function issueResellerPanelLicense(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    tier?: string;
    termDays?: number;
    skuId?: string;
  }
): Promise<LicenseRecord | null> {
  const tier = resellerPanelTier(opts.tier);
  const now = new Date();
  const termDays = opts.termDays && opts.termDays > 0 ? opts.termDays : 365;
  const expiresAt = addDaysIso(now, termDays);
  const graceUntil = addDaysIso(new Date(expiresAt), LICENSE_GRACE_DAYS);
  const { data, error } = await admin
    .from('module_licenses')
    .upsert(
      {
        product_id: 'reseller_panel',
        holder_type: 'reseller',
        holder_id: opts.resellerId,
        tier: tier.tier,
        status: 'active',
        issued_at: now.toISOString(),
        expires_at: expiresAt,
        grace_until: graceUntil,
        seats: tier.seats,
        feature_flags: tier.features,
        white_label_enabled: tier.features.white_label,
        hide_platform_brand: tier.features.hide_platform_brand,
        sku_id: opts.skuId || tier.skuId,
        meter_product: 'reseller_api',
      },
      { onConflict: 'product_id,holder_type,holder_id' }
    )
    .select(LICENSE_SELECT)
    .maybeSingle();
  if (error) return null;
  return mapRow((data as Record<string, unknown> | null) ?? null);
}

export async function issueModuleLicense(
  admin: SupabaseClient,
  opts: {
    productId: string;
    holderType: string;
    holderId: string;
    tier?: string;
    termDays?: number;
    skuId?: string;
  }
): Promise<LicenseRecord | null> {
  const def = productLicenseTier(opts.productId, opts.tier);
  const now = new Date();
  const termDays = opts.termDays && opts.termDays > 0 ? opts.termDays : 365;
  const expiresAt = addDaysIso(now, termDays);
  const graceUntil = addDaysIso(new Date(expiresAt), LICENSE_GRACE_DAYS);
  const { data, error } = await admin
    .from('module_licenses')
    .upsert(
      {
        product_id: opts.productId,
        holder_type: opts.holderType,
        holder_id: opts.holderId,
        tier: def.tier,
        status: 'active',
        issued_at: now.toISOString(),
        expires_at: expiresAt,
        grace_until: graceUntil,
        seats: def.seats,
        feature_flags: def.features,
        white_label_enabled: Boolean(def.features.white_label),
        hide_platform_brand: Boolean(def.features.white_label),
        sku_id: opts.skuId || def.skuId,
        meter_product: def.meterProduct,
      },
      { onConflict: 'product_id,holder_type,holder_id' }
    )
    .select(LICENSE_SELECT)
    .maybeSingle();
  if (error) return null;
  return mapRow((data as Record<string, unknown> | null) ?? null);
}

export async function updateModuleLicense(
  admin: SupabaseClient,
  opts: {
    id: string;
    status?: 'active' | 'suspended' | 'revoked';
    extendDays?: number;
  }
): Promise<LicenseRecord | null> {
  const { data: current } = await admin
    .from('module_licenses')
    .select(LICENSE_SELECT)
    .eq('id', opts.id)
    .maybeSingle();
  if (!current) return null;
  const patch: Record<string, unknown> = {};
  if (opts.status) patch.status = opts.status;
  if (opts.extendDays && opts.extendDays > 0) {
    const base = current.expires_at ? new Date(String(current.expires_at)) : new Date();
    const from = base.getTime() > Date.now() ? base : new Date();
    const expiresAt = addDaysIso(from, opts.extendDays);
    patch.expires_at = expiresAt;
    patch.grace_until = addDaysIso(new Date(expiresAt), LICENSE_GRACE_DAYS);
    if (!opts.status) patch.status = 'active';
  }
  if (!Object.keys(patch).length) return mapRow(current as Record<string, unknown>);
  const { data, error } = await admin
    .from('module_licenses')
    .update(patch)
    .eq('id', opts.id)
    .select(LICENSE_SELECT)
    .maybeSingle();
  if (error) return null;
  return mapRow((data as Record<string, unknown> | null) ?? null);
}
