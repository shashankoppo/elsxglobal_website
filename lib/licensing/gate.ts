/**
 * License gate for sellable modules. Missing table keeps older deploys open.
 * An issued license that is expired, suspended, or revoked blocks the product.
 */

import { evaluateLicense, type LicenseRecord } from './evaluate';

export async function loadHolderLicense(opts: {
  productId: string;
  holderType: string;
  holderId: string;
}): Promise<{ license: LicenseRecord | null; tableReady: boolean }> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const row = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, product_id, holder_type, holder_id, tier, status,
                issued_at, expires_at, grace_until, seats, feature_flags,
                white_label_enabled, white_label_domain, hide_platform_brand
           FROM public.module_licenses
          WHERE product_id = $1 AND holder_type = $2 AND holder_id = $3
          LIMIT 1`,
        [opts.productId, opts.holderType, opts.holderId]
      );
      return res.rows?.[0] as Record<string, unknown> | undefined;
    });
    if (!row) return { license: null, tableReady: true };
    return {
      tableReady: true,
      license: {
        id: String(row.id),
        productId: String(row.product_id),
        holderType: String(row.holder_type),
        holderId: String(row.holder_id),
        tier: String(row.tier || 'starter'),
        status: String(row.status || 'active'),
        issuedAt: row.issued_at ? String(row.issued_at) : null,
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        graceUntil: row.grace_until ? String(row.grace_until) : null,
        seats: Number(row.seats || 0),
        featureFlags: (row.feature_flags as Record<string, boolean> | null) ?? null,
        whiteLabelEnabled: Boolean(row.white_label_enabled),
        whiteLabelDomain: row.white_label_domain ? String(row.white_label_domain) : null,
        hidePlatformBrand: Boolean(row.hide_platform_brand),
      },
    };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : '';
    const missing = /module_licenses|does not exist/i.test(message);
    // Fail-open only when the table is truly absent (pre-migration).
    return { license: null, tableReady: missing ? false : true };
  }
}

async function listCallerLicenseHolderIds(userId: string): Promise<string[]> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const rows = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT entity_id::text AS entity_id
           FROM public.iam_bindings
          WHERE user_id = $1
            AND entity_type = 'customer'
            AND COALESCE(status, 'active') = 'active'`,
        [userId]
      );
      return (res.rows || []) as Array<{ entity_id?: string }>;
    });
    return Array.from(
      new Set([userId, ...rows.map((row) => String(row.entity_id || '')).filter(Boolean)])
    );
  } catch {
    return [userId];
  }
}

export async function callerModuleLicenseBlocks(
  user: { id: string; app_metadata?: Record<string, unknown> | null } | null | undefined,
  productId: string,
): Promise<boolean> {
  if (!user?.id) return true;
  const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
  if (isStaffAdminFromAppMetadata(user)) return false;
  const holders = await listCallerLicenseHolderIds(user.id);
  let tableReady = true;
  for (const holderId of holders) {
    const loaded = await loadHolderLicense({ productId, holderType: 'user', holderId });
    tableReady = loaded.tableReady;
    if (!loaded.tableReady) return false;
    if (loaded.license && evaluateLicense(loaded.license).allowed === true) return false;
  }
  if (!tableReady) return false;
  return true;
}

export async function deskLicenseBlocks(
  user: { id: string; app_metadata?: Record<string, unknown> | null } | null | undefined,
  productId: string,
): Promise<boolean> {
  return callerModuleLicenseBlocks(user, productId);
}

export async function moduleLicenseBlocks(opts: {
  productId: string;
  holderType: string;
  holderId: string;
}): Promise<boolean> {
  const loaded = await loadHolderLicense(opts);
  if (!loaded.tableReady) return false;
  if (!loaded.license) return true;
  return evaluateLicense(loaded.license).allowed !== true;
}

export async function loadLicenseSeatCap(opts: {
  productId: string;
  holderType: string;
  holderId: string;
}): Promise<{ tableReady: boolean; seats: number; allowed: boolean }> {
  const loaded = await loadHolderLicense(opts);
  if (!loaded.tableReady) return { tableReady: false, seats: 0, allowed: true };
  if (!loaded.license) return { tableReady: true, seats: 0, allowed: false };
  const evaluation = evaluateLicense(loaded.license);
  return {
    tableReady: true,
    seats: Math.max(0, Number(loaded.license.seats || 0)),
    allowed: evaluation.allowed === true,
  };
}
