/**
 * Reseller public storefront — slug, public payload, checkout attribution.
 * Public reads use withPgClient and return brand + list prices only.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { getActivePlans } from '@/lib/platform/plan-registry';

export const RESELLER_SLUG_COOKIE = 'vh_reseller_slug';

const RESERVED_SLUGS = new Set([
  'www',
  'api',
  'admin',
  'portal',
  'reseller',
  'vaulthost',
  'auth',
  'app',
  'r',
  'status',
  'docs',
  'downloads',
  'checkout',
  'partners',
]);

export type PublicStorefront = {
  slug: string;
  company_name: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
  catalog: Array<{
    id: string;
    name: string;
    category: string;
    price_monthly_paise: number;
    price_annual_paise: number | null;
    short_description: string;
    maturity: string;
    checkout_href: string;
  }>;
};

export function slugifyStorefront(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function assertStorefrontSlug(raw: string): string {
  const slug = slugifyStorefront(raw);
  if (slug.length < 3) {
    throw new DomainError('validation', 'Storefront slug must be at least 3 characters', 400);
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new DomainError('validation', 'That storefront slug is reserved', 400);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new DomainError('validation', 'Storefront slug must be lowercase letters, numbers, and hyphens', 400);
  }
  return slug;
}

export function publicCatalogForStorefront(slug: string): PublicStorefront['catalog'] {
  return getActivePlans()
    .filter((p) => (p.price_monthly_paise ?? 0) > 0 || (p.price_annual_paise ?? 0) > 0)
    .slice(0, 48)
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price_monthly_paise: p.price_monthly_paise,
      price_annual_paise: p.price_annual_paise ?? null,
      short_description: p.short_description || '',
      maturity: p.maturity || 'ga',
      checkout_href: `/vaulthost/checkout/?plan=${encodeURIComponent(p.id)}&reseller=${encodeURIComponent(slug)}`,
    }));
}

export async function getPublicStorefrontBySlug(slugRaw: string): Promise<PublicStorefront | null> {
  const slug = slugifyStorefront(slugRaw);
  if (!slug) return null;
  const { withPgClient } = await import('@/lib/db/pgFallback');
  try {
    const row = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT storefront_slug, company_name, brand_logo_url, brand_support_email,
                brand_primary_color, brand_tagline, brand_website_url, status
           FROM public.resellers
          WHERE storefront_slug = $1
          LIMIT 1`,
        [slug]
      );
      return res.rows?.[0] as
        | {
            storefront_slug: string;
            company_name: string;
            brand_logo_url: string | null;
            brand_support_email: string | null;
            brand_primary_color: string | null;
            brand_tagline: string | null;
            brand_website_url: string | null;
            status: string;
          }
        | undefined;
    });
    if (!row || row.status !== 'active' || !row.storefront_slug) return null;
    return {
      slug: row.storefront_slug,
      company_name: row.company_name,
      brand_logo_url: row.brand_logo_url,
      brand_support_email: row.brand_support_email,
      brand_primary_color: row.brand_primary_color,
      brand_tagline: row.brand_tagline,
      brand_website_url: row.brand_website_url,
      catalog: publicCatalogForStorefront(row.storefront_slug),
    };
  } catch {
    return null;
  }
}

export async function resolveActiveResellerBySlug(
  slugRaw: string
): Promise<{ id: string; user_id: string; slug: string } | null> {
  const slug = slugifyStorefront(slugRaw);
  if (!slug) return null;
  const { withPgClient } = await import('@/lib/db/pgFallback');
  try {
    const row = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, user_id::text AS user_id, storefront_slug, status
           FROM public.resellers
          WHERE storefront_slug = $1
          LIMIT 1`,
        [slug]
      );
      return res.rows?.[0] as
        | { id: string; user_id: string; storefront_slug: string; status: string }
        | undefined;
    });
    if (!row || row.status !== 'active') return null;
    return { id: row.id, user_id: row.user_id, slug: row.storefront_slug };
  } catch {
    return null;
  }
}

export async function ensureStorefrontSlug(
  admin: SupabaseClient,
  reseller: { id: string; company_name: string; storefront_slug?: string | null }
): Promise<string> {
  if (reseller.storefront_slug) return reseller.storefront_slug;
  const base = slugifyStorefront(reseller.company_name) || 'partner';
  const candidates = [base, `${base}-${reseller.id.slice(0, 6)}`];
  for (const candidate of candidates) {
    let slug: string;
    try {
      slug = assertStorefrontSlug(candidate.length >= 3 ? candidate : `${candidate}-shop`);
    } catch {
      continue;
    }
    const { error } = await admin.from('resellers').update({ storefront_slug: slug }).eq('id', reseller.id);
    if (!error) return slug;
  }
  const fallback = assertStorefrontSlug(`r-${reseller.id.replace(/-/g, '').slice(0, 10)}`);
  await admin.from('resellers').update({ storefront_slug: fallback }).eq('id', reseller.id);
  return fallback;
}

export async function updateStorefrontSlug(
  admin: SupabaseClient,
  opts: { resellerId: string; slug: string }
): Promise<string> {
  const slug = assertStorefrontSlug(opts.slug);
  const { data: taken } = await admin
    .from('resellers')
    .select('id')
    .eq('storefront_slug', slug)
    .neq('id', opts.resellerId)
    .maybeSingle();
  if (taken) throw new DomainError('validation', 'That storefront slug is already in use', 409);
  const { error } = await admin.from('resellers').update({ storefront_slug: slug }).eq('id', opts.resellerId);
  if (error) throw new DomainError('validation', 'Storefront slug was not saved', 503);
  return slug;
}

export async function attributeCheckoutToReseller(opts: {
  resellerSlug: string;
  buyerUserId: string;
}): Promise<{ resellerId: string; slug: string } | null> {
  const resolved = await resolveActiveResellerBySlug(opts.resellerSlug);
  if (!resolved) return null;
  if (resolved.user_id === opts.buyerUserId) return { resellerId: resolved.id, slug: resolved.slug };
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    await withPgClient(async (client) => {
      await client.query(
        `INSERT INTO public.reseller_customers (reseller_id, customer_user_id)
         VALUES ($1::uuid, $2::uuid)
         ON CONFLICT (reseller_id, customer_user_id) DO NOTHING`,
        [resolved.id, opts.buyerUserId]
      );
    });
  } catch {
    /* link is best-effort; order stamp still records attribution */
  }
  return { resellerId: resolved.id, slug: resolved.slug };
}
