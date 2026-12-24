/**
 * Staff authorize: create an active reseller from an approved application.
 * Review stays a separate action. Contact email must already be a portal user.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { validatePartnerTax } from '@/lib/partners/taxIdentity';
import { canStaffAuthorize } from './states';
import type { PartnerApplicationRecord } from './types';

export type AuthorizePartnerResult =
  | { ok: true; reseller: Record<string, unknown>; applicationId: string }
  | { ok: false; status: number; error: string };

async function findPortalUserId(email: string): Promise<string | null> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const found = await withPgClient(async (client: { query: (sql: string, params: string[]) => Promise<{ rows?: Array<{ id?: string }> }> }) => {
      const res = await client.query(
        `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
        [email]
      );
      return res.rows?.[0]?.id || null;
    });
    if (found) return found;
  } catch {
    /* fall through to admin list */
  }
  return null;
}

export async function authorizePartnerApplication(
  admin: SupabaseClient,
  input: { applicationId: string; marginPercent?: number; creditLimitInr?: number }
): Promise<AuthorizePartnerResult> {
  const applicationId = String(input.applicationId || '').trim();
  if (!applicationId) {
    return { ok: false, status: 400, error: 'application id is required' };
  }

  const { data: application, error: loadErr } = await admin
    .from('partner_applications')
    .select('*')
    .eq('id', applicationId)
    .maybeSingle();

  if (loadErr || !application) {
    return { ok: false, status: 404, error: 'Application not found' };
  }

  const row = application as PartnerApplicationRecord;
  if (String(row.status) === 'authorized' && row.reseller_id) {
    return { ok: true, reseller: { id: row.reseller_id }, applicationId };
  }
  if (!canStaffAuthorize(row) && String(row.status) !== 'authorized') {
    return {
      ok: false,
      status: 400,
      error: 'Approve the reseller application before authorizing the office',
    };
  }

  const tax = validatePartnerTax({
    jurisdiction: String(row.jurisdiction || 'IN'),
    taxId: String(row.tax_id || ''),
  });
  if (!tax.ok) {
    return { ok: false, status: 400, error: tax.error };
  }

  const contactEmail = String(row.contact_email || '')
    .trim()
    .toLowerCase();
  const companyName = String(row.company_name || '').trim();
  if (!companyName || !contactEmail) {
    return { ok: false, status: 400, error: 'Application is missing company or contact email' };
  }

  let userId = row.user_id || (await findPortalUserId(contactEmail));
  if (!userId) {
    try {
      const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const match = (listed?.users || []).find(
        (u: { email?: string | null }) => (u.email || '').toLowerCase() === contactEmail
      );
      userId = match?.id || null;
    } catch {
      userId = null;
    }
  }
  if (!userId) {
    return {
      ok: false,
      status: 400,
      error: 'Contact email must already be a registered portal user before authorizing as reseller/partner',
    };
  }

  const marginPercent = Number(input.marginPercent ?? 20);
  const creditLimitInr = Number(input.creditLimitInr ?? 10000);
  if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 80) {
    return { ok: false, status: 400, error: 'margin_percent must be between 0 and 80' };
  }
  if (!Number.isFinite(creditLimitInr) || creditLimitInr < 0) {
    return { ok: false, status: 400, error: 'credit_limit_inr must be >= 0' };
  }

  const resellerRow = {
    user_id: userId,
    company_name: companyName,
    contact_email: contactEmail,
    margin_percent: marginPercent,
    credit_limit_paise: Math.round(creditLimitInr * 100),
    credit_used_paise: 0,
    commission_payable_paise: 0,
    balance_paise: 0,
    settlement_mode: 'commission_payout',
    allow_commission_offset: false,
    status: 'active',
    program: 'reseller',
    jurisdiction: tax.jurisdiction,
    tax_id: tax.taxId,
    gst_number: tax.gstNumber,
  };

  const { data: inserted, error: insertErr } = await admin
    .from('resellers')
    .upsert(resellerRow, { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();

  if (insertErr || !inserted) {
    return { ok: false, status: 503, error: 'Reseller authorization failed' };
  }

  const resellerId = String((inserted as { id?: string }).id || '');
  if (resellerId) {
    try {
      const { data: authUser } = await admin.auth.admin.getUserById(userId);
      const prev = (authUser?.user?.app_metadata || {}) as Record<string, unknown>;
      await admin.auth.admin.updateUserById(userId, {
        app_metadata: { ...prev, reseller_id: resellerId },
      });
    } catch {
      /* office still opens from the resellers row */
    }
    const { issueResellerPanelLicense } = await import('@/lib/licensing/store');
    await issueResellerPanelLicense(admin, { resellerId, tier: 'starter' });
  }

  const patch = {
    status: 'authorized',
    user_id: userId,
    reseller_id: resellerId || null,
    authorized_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { error: updErr } = await admin.from('partner_applications').update(patch).eq('id', applicationId);
  if (updErr) {
    return { ok: false, status: 503, error: 'Reseller created, but the application status was not updated' };
  }

  return { ok: true, reseller: inserted as Record<string, unknown>, applicationId };
}
