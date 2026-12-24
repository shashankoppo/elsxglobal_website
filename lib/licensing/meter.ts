/**
 * License usage metering hooks. Writes first-party usage rows when the table exists.
 * Failures never grant extra entitlement.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export async function meterLicenseUsage(
  admin: SupabaseClient,
  opts: {
    licenseId: string;
    productId: string;
    holderId: string;
    quantity?: number;
    unit?: string;
  }
): Promise<void> {
  const quantity = Number.isFinite(opts.quantity) ? Number(opts.quantity) : 1;
  try {
    await admin.from('module_license_usage').insert({
      license_id: opts.licenseId,
      product_id: opts.productId,
      holder_id: opts.holderId,
      quantity,
      unit: opts.unit || 'requests',
      recorded_at: new Date().toISOString(),
    });
  } catch {
    // Metering is best-effort; entitlement already evaluated.
  }
}
