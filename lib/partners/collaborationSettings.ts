/**
 * Partner / reseller collaboration settings — portal-editable preferences + brand.
 * Mirrors brand kit fields onto resellers when reseller_id is present.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { PartnerProgramId } from '@/lib/partners/programs';

export interface CollaborationSettings {
  id?: string;
  user_id: string;
  reseller_id?: string | null;
  program: PartnerProgramId;
  display_name?: string | null;
  support_email?: string | null;
  escalation_email?: string | null;
  timezone: string;
  preferred_locale: string;
  notify_orders: boolean;
  notify_payouts: boolean;
  notify_deal_rooms: boolean;
  allow_customer_invites: boolean;
  allow_api_keys: boolean;
  brand_logo_url?: string | null;
  brand_primary_color?: string | null;
  brand_tagline?: string | null;
  brand_website_url?: string | null;
  notes?: string | null;
}

const DEFAULTS = {
  timezone: 'Asia/Kolkata',
  preferred_locale: 'en-IN',
  notify_orders: true,
  notify_payouts: true,
  notify_deal_rooms: true,
  allow_customer_invites: true,
  allow_api_keys: true,
} as const;

export async function getCollaborationSettings(
  admin: SupabaseClient,
  userId: string,
  program: PartnerProgramId = 'reseller'
): Promise<CollaborationSettings> {
  const { data } = await admin
    .from('partner_collaboration_settings')
    .select('*')
    .eq('user_id', userId)
    .eq('program', program)
    .maybeSingle();

  if (data) return data as CollaborationSettings;

  // Bootstrap from reseller brand kit when present
  const { data: reseller } = await admin
    .from('resellers')
    .select(
      'id, company_name, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url, program'
    )
    .eq('user_id', userId)
    .maybeSingle();

  return {
    user_id: userId,
    reseller_id: reseller?.id || null,
    program: (reseller?.program as PartnerProgramId) || program,
    display_name: reseller?.company_name || null,
    support_email: reseller?.brand_support_email || null,
    ...DEFAULTS,
    brand_logo_url: reseller?.brand_logo_url || null,
    brand_primary_color: reseller?.brand_primary_color || null,
    brand_tagline: reseller?.brand_tagline || null,
    brand_website_url: reseller?.brand_website_url || null,
  };
}

export async function upsertCollaborationSettings(
  admin: SupabaseClient,
  userId: string,
  patch: Partial<CollaborationSettings> & { program?: PartnerProgramId }
): Promise<CollaborationSettings> {
  const program = patch.program || 'reseller';
  const existing = await getCollaborationSettings(admin, userId, program);

  const row = {
    user_id: userId,
    reseller_id: patch.reseller_id ?? existing.reseller_id ?? null,
    program,
    display_name: patch.display_name ?? existing.display_name ?? null,
    support_email: patch.support_email ?? existing.support_email ?? null,
    escalation_email: patch.escalation_email ?? existing.escalation_email ?? null,
    timezone: patch.timezone ?? existing.timezone ?? DEFAULTS.timezone,
    preferred_locale: patch.preferred_locale ?? existing.preferred_locale ?? DEFAULTS.preferred_locale,
    notify_orders: patch.notify_orders ?? existing.notify_orders ?? true,
    notify_payouts: patch.notify_payouts ?? existing.notify_payouts ?? true,
    notify_deal_rooms: patch.notify_deal_rooms ?? existing.notify_deal_rooms ?? true,
    allow_customer_invites:
      patch.allow_customer_invites ?? existing.allow_customer_invites ?? true,
    allow_api_keys: patch.allow_api_keys ?? existing.allow_api_keys ?? true,
    brand_logo_url: patch.brand_logo_url ?? existing.brand_logo_url ?? null,
    brand_primary_color: patch.brand_primary_color ?? existing.brand_primary_color ?? null,
    brand_tagline: patch.brand_tagline ?? existing.brand_tagline ?? null,
    brand_website_url: patch.brand_website_url ?? existing.brand_website_url ?? null,
    notes: patch.notes ?? existing.notes ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from('partner_collaboration_settings')
    .upsert(row, { onConflict: 'user_id,program' })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'Settings save failed');

  // Mirror brand onto reseller row when linked
  if (data.reseller_id) {
    await admin
      .from('resellers')
      .update({
        brand_logo_url: data.brand_logo_url,
        brand_support_email: data.support_email,
        brand_primary_color: data.brand_primary_color,
        brand_tagline: data.brand_tagline,
        brand_website_url: data.brand_website_url,
      })
      .eq('id', data.reseller_id);
  }

  return data as CollaborationSettings;
}
