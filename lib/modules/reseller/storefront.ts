/**
 * Reseller public storefront — slug, public payload, checkout attribution.
 * Public reads use withPgClient and return brand + list prices only.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { getActivePlans } from '@/lib/platform/plan-registry';
import type {
  PublicStorefront,
  PublicStorefrontLookup,
  PublicStorefrontPlan,
  PublicStorefrontRow,
} from './storefront-types';
import { STOREFRONT_VAULTHOST_CHECKOUT } from './storefront-types';
import { defaultResellerSiteConfig, normalizeResellerSiteConfig } from './site';
import { isStorefrontCustomerCategory, storefrontFamilyRank } from './storefront-present';

export type {
  PublicStorefront,
  PublicStorefrontGate,
  PublicStorefrontLookup,
  PublicStorefrontPlan,
  PublicStorefrontRow,
} from './storefront-types';
export { STOREFRONT_VAULTHOST_CHECKOUT } from './storefront-types';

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

export function isPublicStorefrontSlug(raw: string): boolean {
  try {
    assertStorefrontSlug(raw);
    return true;
  } catch {
    return false;
  }
}

export function storefrontCheckoutHref(planId: string, slug: string): string {
  return `${STOREFRONT_VAULTHOST_CHECKOUT}?plan=${encodeURIComponent(planId)}&reseller=${encodeURIComponent(slug)}`;
}

export function publicCatalogForStorefront(slug: string): PublicStorefrontPlan[] {
  return getActivePlans()
    .filter((p) => (p.price_monthly_paise ?? 0) > 0 || (p.price_annual_paise ?? 0) > 0)
    .filter((p) => isStorefrontCustomerCategory(p.category))
    .slice()
    .sort((a, b) => {
      const family = storefrontFamilyRank(a.category) - storefrontFamilyRank(b.category);
      if (family !== 0) return family;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price_monthly_paise: p.price_monthly_paise,
      price_annual_paise: p.price_annual_paise ?? null,
      short_description: p.short_description || '',
      features: (p.features || []).slice(0, 6),
      maturity: p.maturity || 'ga',
      checkout_href: storefrontCheckoutHref(p.id, slug),
      is_popular: Boolean(p.is_popular),
    }));
}

export function classifyPublicStorefrontLookup(opts: {
  slugRaw: string;
  row: PublicStorefrontRow | null;
  unavailable?: boolean;
}): PublicStorefrontLookup {
  const slug = slugifyStorefront(opts.slugRaw);
  if (opts.unavailable) {
    return { gate: 'unavailable', slug, storefront: null };
  }
  if (!isPublicStorefrontSlug(opts.slugRaw) && !isPublicStorefrontSlug(slug)) {
    return { gate: 'invalid', slug, storefront: null };
  }
  if (!opts.row || !opts.row.storefront_slug) {
    return { gate: 'unknown', slug, storefront: null };
  }
  if (opts.row.status !== 'active' || opts.row.license_allowed === false) {
    return { gate: 'blocked', slug: opts.row.storefront_slug, storefront: null };
  }

  const catalog = publicCatalogForStorefront(opts.row.storefront_slug);
  const defaults = defaultResellerSiteConfig({
    companyName: opts.row.company_name,
    tagline: opts.row.brand_tagline,
  });
  const site = normalizeResellerSiteConfig(opts.row.site_config, defaults);
  if (!site.published) {
    return { gate: 'blocked', slug: opts.row.storefront_slug, storefront: null };
  }
  const hidePlatformBrand = Boolean(opts.row.hide_platform_brand) && site.hidePlatformBrand;
  const storefront: PublicStorefront = {
    slug: opts.row.storefront_slug,
    company_name: opts.row.company_name,
    brand_logo_url: opts.row.brand_logo_url,
    brand_support_email: opts.row.brand_support_email,
    brand_primary_color: opts.row.brand_primary_color,
    brand_tagline: opts.row.brand_tagline,
    brand_website_url: opts.row.brand_website_url,
    catalog,
    site: { ...site, hidePlatformBrand },
    custom_domain:
      opts.row.domain_status === 'verified' && opts.row.custom_domain ? opts.row.custom_domain : null,
    hide_platform_brand: hidePlatformBrand,
  };
  return {
    gate: catalog.length ? 'ready' : 'empty',
    slug: opts.row.storefront_slug,
    storefront,
  };
}

export function publicStorefrontHttpStatus(gate: PublicStorefrontLookup['gate']): number {
  if (gate === 'ready' || gate === 'empty') return 200;
  if (gate === 'invalid') return 400;
  if (gate === 'blocked') return 403;
  if (gate === 'unavailable') return 503;
  return 404;
}

export function publicStorefrontErrorMessage(gate: PublicStorefrontLookup['gate']): string {
  if (gate === 'invalid') return 'This storefront address is not valid.';
  if (gate === 'blocked') return 'This reseller office is not selling on the public catalog.';
  if (gate === 'unavailable') return 'The catalog could not be loaded.';
  if (gate === 'unknown') return 'No reseller storefront uses this slug.';
  return 'Storefront not found';
}

async function readStorefrontRow(slug: string): Promise<PublicStorefrontRow | null> {
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const row = await withPgClient(async (client) => {
    try {
      const licensed = await client.query(
        `SELECT r.storefront_slug, r.company_name, r.brand_logo_url, r.brand_support_email,
                r.brand_primary_color, r.brand_tagline, r.brand_website_url, r.status,
                r.site_config, r.custom_domain, r.domain_status,
                COALESCE(l.hide_platform_brand, false) AS hide_platform_brand,
                CASE
                  WHEN l.id IS NULL THEN false
                  WHEN l.status IN ('suspended', 'revoked') THEN false
                  WHEN l.expires_at < now() AND (l.grace_until IS NULL OR l.grace_until < now()) THEN false
                  ELSE true
                END AS license_allowed
           FROM public.resellers r
           LEFT JOIN public.module_licenses l
             ON l.product_id = 'reseller_panel'
            AND l.holder_type = 'reseller'
            AND l.holder_id = r.id::text
          WHERE r.storefront_slug = $1
          LIMIT 1`,
        [slug]
      );
      return (licensed.rows?.[0] as PublicStorefrontRow | undefined) ?? null;
    } catch {
      const res = await client.query(
        `SELECT storefront_slug, company_name, brand_logo_url, brand_support_email,
                brand_primary_color, brand_tagline, brand_website_url, status
           FROM public.resellers
          WHERE storefront_slug = $1
          LIMIT 1`,
        [slug]
      );
      return (res.rows?.[0] as PublicStorefrontRow | undefined) ?? null;
    }
  });
  return row;
}

export async function lookupPublicStorefrontByHost(hostRaw: string): Promise<PublicStorefrontLookup> {
  const { bareHostname, isPlatformHostname } = await import('./hosts');
  const host = bareHostname(hostRaw);
  if (!host || isPlatformHostname(host)) {
    return { gate: 'unknown', slug: '', storefront: null };
  }
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const slug = await withPgClient(async (client) => {
      const res = await client.query(`SELECT public.lookup_reseller_public_host($1) AS slug`, [host]);
      return (res.rows?.[0]?.slug as string | undefined) || null;
    });
    if (!slug) return { gate: 'unknown', slug: '', storefront: null };
    return lookupPublicStorefrontBySlug(slug);
  } catch {
    return { gate: 'unavailable', slug: '', storefront: null };
  }
}

export async function lookupPublicStorefrontBySlug(slugRaw: string): Promise<PublicStorefrontLookup> {
  const slug = slugifyStorefront(slugRaw);
  if (!isPublicStorefrontSlug(slugRaw) && !isPublicStorefrontSlug(slug)) {
    return classifyPublicStorefrontLookup({ slugRaw, row: null });
  }
  try {
    const row = await readStorefrontRow(slug);
    return classifyPublicStorefrontLookup({ slugRaw: slug, row });
  } catch {
    return classifyPublicStorefrontLookup({ slugRaw: slug, row: null, unavailable: true });
  }
}

export async function getPublicStorefrontBySlug(slugRaw: string): Promise<PublicStorefront | null> {
  const lookup = await lookupPublicStorefrontBySlug(slugRaw);
  if (lookup.gate !== 'ready' && lookup.gate !== 'empty') return null;
  return lookup.storefront;
}

export async function resolveActiveResellerBySlug(
  slugRaw: string
): Promise<{ id: string; user_id: string; slug: string } | null> {
  const slug = slugifyStorefront(slugRaw);
  if (!slug) return null;
  const { withPgClient } = await import('@/lib/db/pgFallback');
  try {
    const row = await withPgClient(async (client) => {
      try {
        const licensed = await client.query(
          `SELECT r.id::text AS id, r.user_id::text AS user_id, r.storefront_slug, r.status,
                  CASE
                    WHEN l.id IS NULL THEN false
                    WHEN l.status IN ('suspended', 'revoked') THEN false
                    WHEN l.expires_at < now() AND (l.grace_until IS NULL OR l.grace_until < now()) THEN false
                    ELSE true
                  END AS license_allowed
             FROM public.resellers r
             LEFT JOIN public.module_licenses l
               ON l.product_id = 'reseller_panel'
              AND l.holder_type = 'reseller'
              AND l.holder_id = r.id::text
            WHERE r.storefront_slug = $1
            LIMIT 1`,
          [slug]
        );
        return licensed.rows?.[0] as
          | { id: string; user_id: string; storefront_slug: string; status: string; license_allowed?: boolean }
          | undefined;
      } catch {
        const res = await client.query(
          `SELECT id::text AS id, user_id::text AS user_id, storefront_slug, status
             FROM public.resellers
            WHERE storefront_slug = $1
            LIMIT 1`,
          [slug]
        );
        return res.rows?.[0] as
          | { id: string; user_id: string; storefront_slug: string; status: string; license_allowed?: boolean }
          | undefined;
      }
    });
    if (!row || row.status !== 'active' || row.license_allowed === false) return null;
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
    const { resellerPanelTier } = await import('@/lib/licensing/tiers');
    await withPgClient(async (client) => {
      const existing = await client.query(
        `SELECT id FROM public.reseller_customers
         WHERE reseller_id = $1::uuid AND customer_user_id = $2::uuid
         LIMIT 1`,
        [resolved.id, opts.buyerUserId]
      );
      if (existing.rowCount) return;
      let tier: string | null = null;
      try {
        const license = await client.query(
          `SELECT tier FROM public.module_licenses
           WHERE product_id = 'reseller_panel' AND holder_type = 'reseller' AND holder_id = $1::uuid
           LIMIT 1`,
          [resolved.id]
        );
        tier = license.rows[0]?.tier ? String(license.rows[0].tier) : null;
      } catch {
        tier = null;
      }
      if (tier) {
        const maxCustomers = resellerPanelTier(tier).maxCustomers;
        if (maxCustomers > 0) {
          const counted = await client.query(
            `SELECT COUNT(*)::int AS n FROM public.reseller_customers WHERE reseller_id = $1::uuid`,
            [resolved.id]
          );
          if (Number(counted.rows[0]?.n || 0) >= maxCustomers) return;
        }
      }
      await client.query(
        `INSERT INTO public.reseller_customers (reseller_id, customer_user_id)
         VALUES ($1::uuid, $2::uuid)
         ON CONFLICT (reseller_id, customer_user_id) DO NOTHING`,
        [resolved.id, opts.buyerUserId]
      );
    });
  } catch {
    /* cap or link failure leaves the order stamp; do not bypass the customer cap */
  }
  return { resellerId: resolved.id, slug: resolved.slug };
}
