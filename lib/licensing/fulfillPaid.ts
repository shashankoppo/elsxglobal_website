/**
 * Issue or extend a module license after a paid order is claimed.
 * Idempotent upsert on (product_id, holder_type, holder_id).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { addDaysIso, LICENSE_GRACE_DAYS } from './evaluate';
import { getLicenseForHolder, issueModuleLicense, issueResellerPanelLicense } from './store';
import { licenseTermDays, mapPlanToLicenseSku } from './skuMap';
import type { LicenseRecord } from './evaluate';

export async function issueLicenseForPaidOrder(
  admin: SupabaseClient,
  order: {
    user_id?: unknown;
    plan_id?: unknown;
    billing_cycle?: unknown;
    term_months?: unknown;
  }
): Promise<{ issued: boolean; license: LicenseRecord | null; skipped: boolean }> {
  const mapping = mapPlanToLicenseSku(order.plan_id ? String(order.plan_id) : null);
  if (!mapping) return { issued: false, license: null, skipped: true };
  const userId = String(order.user_id || '').trim();
  if (!userId) return { issued: false, license: null, skipped: false };

  const termDays = licenseTermDays(
    order.billing_cycle ? String(order.billing_cycle) : 'monthly',
    Number(order.term_months) || 1
  );

  let holderType = 'user';
  let holderId = userId;
  if (mapping.holder === 'reseller') {
    const { data: reseller } = await admin
      .from('resellers')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (!reseller?.id) {
      // Reseller-panel licenses are gated on holder_type=reseller + reseller id.
      // Issuing holder_type=user would mint a license the reseller desk cannot see.
      return { issued: false, license: null, skipped: false };
    }
    holderType = 'reseller';
    holderId = String(reseller.id);
  }

  const existing = await getLicenseForHolder(admin, {
    productId: mapping.productId,
    holderType,
    holderId,
  });
  if (!existing.tableReady) {
    return { issued: false, license: null, skipped: false };
  }

  const now = new Date();
  const currentExpiry = existing.license?.expiresAt ? Date.parse(existing.license.expiresAt) : NaN;
  const base = Number.isFinite(currentExpiry) && currentExpiry > now.getTime()
    ? new Date(currentExpiry)
    : now;
  const expiresAt = addDaysIso(base, termDays);
  const graceUntil = addDaysIso(new Date(expiresAt), LICENSE_GRACE_DAYS);

  if (mapping.productId === 'reseller_panel' && holderType === 'reseller') {
    const issued = await issueResellerPanelLicense(admin, {
      resellerId: holderId,
      tier: mapping.tier,
      termDays,
      skuId: mapping.skuId,
    });
    if (!issued) return { issued: false, license: null, skipped: false };
    if (existing.license) {
      await admin
        .from('module_licenses')
        .update({
          expires_at: expiresAt,
          grace_until: graceUntil,
          status: 'active',
          sku_id: mapping.skuId,
          updated_at: now.toISOString(),
        })
        .eq('product_id', 'reseller_panel')
        .eq('holder_type', holderType)
        .eq('holder_id', holderId);
    }
    const refreshed = await getLicenseForHolder(admin, {
      productId: mapping.productId,
      holderType,
      holderId,
    });
    return { issued: Boolean(refreshed.license), license: refreshed.license, skipped: false };
  }

  const issued = await issueModuleLicense(admin, {
    productId: mapping.productId,
    holderType,
    holderId,
    tier: mapping.tier,
    termDays,
    skuId: mapping.skuId,
  });
  if (!issued) return { issued: false, license: null, skipped: false };

  if (existing.license) {
    await admin
      .from('module_licenses')
      .update({
        expires_at: expiresAt,
        grace_until: graceUntil,
        status: 'active',
        tier: mapping.tier,
        sku_id: mapping.skuId,
        updated_at: now.toISOString(),
      })
      .eq('product_id', mapping.productId)
      .eq('holder_type', holderType)
      .eq('holder_id', holderId);
    const refreshed = await getLicenseForHolder(admin, {
      productId: mapping.productId,
      holderType,
      holderId,
    });
    return { issued: Boolean(refreshed.license), license: refreshed.license, skipped: false };
  }

  return { issued: true, license: issued, skipped: false };
}
