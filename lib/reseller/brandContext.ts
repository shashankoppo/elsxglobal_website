/**
 * Portal white-label brand resolution.
 * Customers under a reseller see that reseller's brand kit in portal chrome.
 * Reads use the signed-in or anon client against brand-only views.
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

export const BRAND_SELECT =
  'id, company_name, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url';

const PUBLIC_BRAND_SELECT = `${BRAND_SELECT}, storefront_slug`;

/**
 * Resolve portal chrome brand for a signed-in user.
 * Prefer linked reseller_customers → session brand view; else own reseller kit; else platform.
 * The session view returns brand-kit columns only and is scoped to auth.uid().
 */
export async function resolvePortalBrand(
  client: SupabaseClient,
  userId: string
): Promise<PortalBrandContext> {
  const { data: link } = await client
    .from('reseller_customers')
    .select('reseller_id')
    .eq('customer_user_id', userId)
    .limit(1)
    .maybeSingle();

  if (link?.reseller_id) {
    const { data: reseller } = await client
      .from('reseller_brand_for_session')
      .select(BRAND_SELECT)
      .eq('id', link.reseller_id)
      .maybeSingle();
    if (reseller) {
      return fromResellerRow(reseller as ResellerBrandRow, 'reseller_customer');
    }
  }

  const { data: owned } = await client
    .from('resellers')
    .select(BRAND_SELECT)
    .eq('user_id', userId)
    .maybeSingle();

  if (owned) {
    return fromResellerRow(owned as ResellerBrandRow, 'reseller_owner');
  }

  return { ...PLATFORM_PORTAL_BRAND };
}

/**
 * Public white-label brand for an active storefront slug.
 * Returns brand-kit columns only. reseller_id is omitted from the public card.
 */
export async function resolvePublicBrandBySlug(
  client: SupabaseClient,
  slugRaw: string
): Promise<PortalBrandContext | null> {
  const slug = String(slugRaw || '')
    .trim()
    .toLowerCase();
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;

  const { data } = await client
    .from('reseller_public_storefront_brand')
    .select(PUBLIC_BRAND_SELECT)
    .eq('storefront_slug', slug)
    .maybeSingle();

  if (!data) return null;
  const brand = fromResellerRow(data as ResellerBrandRow, 'reseller_customer');
  return { ...brand, reseller_id: null };
}

/** Strip secrets and internal ids from a brand payload. */
export function publicBrandPayload(brand: PortalBrandContext): PortalBrandContext {
  return {
    source: brand.source,
    reseller_id: brand.source === 'platform' ? null : brand.reseller_id,
    display_name: brand.display_name,
    logo_url: brand.logo_url,
    primary_color: brand.primary_color,
    support_email: brand.support_email,
    tagline: brand.tagline,
    website_url: brand.website_url,
  };
}

/** Pure helper for tests — map a raw reseller row without DB. */
export function brandFromResellerRow(
  row: ResellerBrandRow,
  source: Exclude<PortalBrandSource, 'platform'> = 'reseller_customer'
): PortalBrandContext {
  return fromResellerRow(row, source);
}
