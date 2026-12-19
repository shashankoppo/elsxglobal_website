/**
 * Portal white-label brand resolution.
 * Customers under a reseller see that reseller's brand kit in portal chrome.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { CONTACT } from '@/lib/contact';

export type PortalBrandSource = 'reseller_customer' | 'reseller_owner' | 'platform';

export type PortalBrandContext = {
  source: PortalBrandSource;
  reseller_id: string | null;
  display_name: string;
  logo_url: string | null;
  primary_color: string | null;
  support_email: string;
  tagline: string | null;
  website_url: string | null;
};

export const PLATFORM_PORTAL_BRAND: PortalBrandContext = {
  source: 'platform',
  reseller_id: null,
  display_name: CONTACT.company.brand,
  logo_url: null,
  primary_color: null,
  support_email: CONTACT.email.support,
  tagline: null,
  website_url: CONTACT.website.main,
};

type ResellerBrandRow = {
  id: string;
  company_name: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
};

function fromResellerRow(
  row: ResellerBrandRow,
  source: Exclude<PortalBrandSource, 'platform'>
): PortalBrandContext {
  const color = row.brand_primary_color?.trim() || null;
  const safeColor = color && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : null;
  const logo = row.brand_logo_url?.trim() || null;
  const safeLogo = logo && /^https:\/\//i.test(logo) ? logo : null;
  const website = row.brand_website_url?.trim() || null;
  const safeWebsite = website && /^https:\/\//i.test(website) ? website : null;

  return {
    source,
    reseller_id: row.id,
    display_name: (row.company_name || '').trim() || CONTACT.company.brand,
    logo_url: safeLogo,
    primary_color: safeColor,
    support_email:
      (row.brand_support_email || '').trim().toLowerCase() || CONTACT.email.support,
    tagline: (row.brand_tagline || '').trim() || null,
    website_url: safeWebsite,
  };
}

const BRAND_SELECT =
  'id, company_name, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url';

/**
 * Resolve portal chrome brand for a signed-in user.
 * Prefer linked reseller_customers → reseller kit; else own reseller row; else platform.
 * Uses service-role client (customers cannot SELECT parent reseller brand via RLS).
 */
export async function resolvePortalBrand(
  admin: SupabaseClient,
  userId: string
): Promise<PortalBrandContext> {
  const { data: link } = await admin
    .from('reseller_customers')
    .select('reseller_id')
    .eq('customer_user_id', userId)
    .limit(1)
    .maybeSingle();

  if (link?.reseller_id) {
    const { data: reseller } = await admin
      .from('resellers')
      .select(BRAND_SELECT)
      .eq('id', link.reseller_id)
      .maybeSingle();
    if (reseller) {
      return fromResellerRow(reseller as ResellerBrandRow, 'reseller_customer');
    }
  }

  const { data: owned } = await admin
    .from('resellers')
    .select(BRAND_SELECT)
    .eq('user_id', userId)
    .maybeSingle();

  if (owned) {
    return fromResellerRow(owned as ResellerBrandRow, 'reseller_owner');
  }

  return { ...PLATFORM_PORTAL_BRAND };
}

/** Pure helper for tests — map a raw reseller row without DB. */
export function brandFromResellerRow(
  row: ResellerBrandRow,
  source: Exclude<PortalBrandSource, 'platform'> = 'reseller_customer'
): PortalBrandContext {
  return fromResellerRow(row, source);
}
