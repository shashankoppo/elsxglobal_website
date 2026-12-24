/**
 * Partner / reseller collaboration settings — portal-editable preferences + brand.
 * Mirrors brand kit fields onto the caller's own resellers row when linked.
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

export const COLLABORATION_SETTINGS_SELECT =
  'id, user_id, reseller_id, program, display_name, support_email, escalation_email, timezone, preferred_locale, notify_orders, notify_payouts, notify_deal_rooms, allow_customer_invites, allow_api_keys, brand_logo_url, brand_primary_color, brand_tagline, brand_website_url, notes';

const RESELLER_BRAND_SELECT =
  'id, company_name, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url, program';

const DEFAULTS = {
  timezone: 'Asia/Kolkata',
  preferred_locale: 'en-IN',
  notify_orders: true,
  notify_payouts: true,
  notify_deal_rooms: true,
  allow_customer_invites: true,
  allow_api_keys: true,
} as const;

export function publicCollaborationSettings(
  row: CollaborationSettings,
): CollaborationSettings {
  return {
    id: row.id,
    user_id: row.user_id,
    reseller_id: row.reseller_id ?? null,
    program: row.program,
    display_name: row.display_name ?? null,
    support_email: row.support_email ?? null,
    escalation_email: row.escalation_email ?? null,
    timezone: row.timezone,
    preferred_locale: row.preferred_locale,
    notify_orders: Boolean(row.notify_orders),
    notify_payouts: Boolean(row.notify_payouts),
    notify_deal_rooms: Boolean(row.notify_deal_rooms),
    allow_customer_invites: Boolean(row.allow_customer_invites),
    allow_api_keys: Boolean(row.allow_api_keys),
    brand_logo_url: row.brand_logo_url ?? null,
    brand_primary_color: row.brand_primary_color ?? null,
    brand_tagline: row.brand_tagline ?? null,
    brand_website_url: row.brand_website_url ?? null,
    notes: row.notes ?? null,
  };
}

async function loadCallerReseller(client: SupabaseClient, userId: string) {
  const { data: reseller } = await client
    .from('resellers')
    .select(RESELLER_BRAND_SELECT)
    .eq('user_id', userId)
    .maybeSingle();
  return reseller;
}

export async function getCollaborationSettings(
  client: SupabaseClient,
  userId: string,
  program: PartnerProgramId = 'reseller'
): Promise<CollaborationSettings> {
  const { data } = await client
    .from('partner_collaboration_settings')
    .select(COLLABORATION_SETTINGS_SELECT)
    .eq('user_id', userId)
    .eq('program', program)
    .maybeSingle();

  if (data) return publicCollaborationSettings(data as CollaborationSettings);

  const reseller = await loadCallerReseller(client, userId);

  return publicCollaborationSettings({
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
  });
}

export async function upsertCollaborationSettings(
  client: SupabaseClient,
  userId: string,
  patch: Partial<CollaborationSettings> & { program?: PartnerProgramId }
): Promise<CollaborationSettings> {
  const program = patch.program || 'reseller';
  const existing = await getCollaborationSettings(client, userId, program);
  const reseller = await loadCallerReseller(client, userId);

  const row = {
    user_id: userId,
    reseller_id: reseller?.id || null,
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

  const { data, error } = await client
    .from('partner_collaboration_settings')
    .upsert(row, { onConflict: 'user_id,program' })
    .select(COLLABORATION_SETTINGS_SELECT)
    .single();

  if (error || !data) throw new Error('Settings save failed');

  if (data.reseller_id) {
    await client
      .from('resellers')
      .update({
        brand_logo_url: data.brand_logo_url,
        brand_support_email: data.support_email,
        brand_primary_color: data.brand_primary_color,
        brand_tagline: data.brand_tagline,
        brand_website_url: data.brand_website_url,
      })
      .eq('id', data.reseller_id)
      .eq('user_id', userId);
  }

  return publicCollaborationSettings(data as CollaborationSettings);
}
