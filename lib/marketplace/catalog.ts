/**
 * First-party App Store catalog seed + DB listing helpers.
 * Seed listings are always available even before migration seed runs.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { FirstPartyListingSeed, MarketplaceListing } from '@/lib/marketplace/types';

/** Curated first-party apps — industry-style storefront, honest maturity. */
export const FIRST_PARTY_LISTINGS: readonly FirstPartyListingSeed[] = [
  {
    slug: 'vaultdns-anycast',
    name: 'VaultDNS',
    tagline: 'Portal zones and records',
    description:
      'First-party DNS product. Zones via /api/cloud/dns. Requires a paid DNS plan entitlement. Public resolution depends on registrar delegation. Not an anycast DNS network.',
    category: 'integration',
    maturity: 'ga',
    pricing_model: 'paid_plan',
    plan_id: 'dns-starter',
    price_monthly_paise: 0,
    install_kind: 'entitlement',
    connector_id: 'powerdns',
    homepage_url: '/vaulthost/dns',
  },
  {
    slug: 'vaultanalytics',
    name: 'VaultAnalytics',
    tagline: 'First-party product analytics',
    description: 'First-party site analytics with write keys. Manage sites from Portal → Analytics.',
    category: 'analytics',
    maturity: 'ga',
    pricing_model: 'paid_plan',
    plan_id: 'analytics-starter',
    price_monthly_paise: 0,
    install_kind: 'entitlement',
    homepage_url: '/portal/analytics',
  },
  {
    slug: 'vaultai-gateway',
    name: 'VaultAI Gateway',
    tagline: 'Multi-model API with paid entitlement',
    description: 'VaultAI Gateway routes the models configured on your account.',
    category: 'ai',
    maturity: 'ga',
    pricing_model: 'paid_plan',
    plan_id: 'ai-gateway-starter',
    price_monthly_paise: 0,
    install_kind: 'entitlement',
    homepage_url: '/portal/cloud/ai',
  },
  {
    slug: 'daily-backup-retainer',
    name: 'Daily Backup Retainer',
    tagline: 'Daily backup for your VaultHost services',
    description: 'A daily backup retainer for the services named on your account. Scope is confirmed with support.',
    category: 'backup',
    maturity: 'ga',
    pricing_model: 'paid_plan',
    plan_id: 'backup-daily',
    price_monthly_paise: 49900,
    install_kind: 'addon',
    homepage_url: '/vaulthost/pricing?category=backup',
  },
  {
    slug: 'edge-cdn-control',
    name: 'VaultCDN Control',
    tagline: 'CDN policy plane (beta)',
    description:
      'Manage VaultCDN cache policy from the portal. Coverage is confirmed for your account at onboarding.',
    category: 'edge',
    maturity: 'beta',
    pricing_model: 'paid_plan',
    plan_id: 'cdn-starter',
    price_monthly_paise: 149900,
    install_kind: 'manual',
    homepage_url: '/portal/cloud/cdn',
  },
  {
    slug: 'edge-waf-control',
    name: 'VaultWAF Control',
    tagline: 'WAF policy plane (beta)',
    description:
      'Write detect or block policy for VaultWAF. Live enforcement is confirmed for the domains you name.',
    category: 'security',
    maturity: 'beta',
    pricing_model: 'paid_plan',
    plan_id: 'waf-starter',
    price_monthly_paise: 199900,
    install_kind: 'manual',
    homepage_url: '/portal/cloud/waf',
  },
  {
    slug: 'razorpay-checkout',
    name: 'Razorpay Checkout',
    tagline: 'INR settlement processor',
    description: 'Platform payment connector. Always available for India settlement.',
    category: 'commerce',
    maturity: 'ga',
    pricing_model: 'free',
    price_monthly_paise: 0,
    install_kind: 'connector',
    connector_id: 'razorpay',
  },
  {
    slug: 'stripe-mor',
    name: 'Stripe MoR Adapter',
    tagline: 'Optional INR PaymentIntent path',
    description:
      'Enabled only when admin turns Stripe on and keys are present. Same fulfillOrder claim path as Razorpay.',
    category: 'commerce',
    maturity: 'beta',
    pricing_model: 'free',
    price_monthly_paise: 0,
    install_kind: 'connector',
    connector_id: 'stripe',
  },
  {
    slug: 'coneshare-vdr',
    name: 'VaultVDR',
    tagline: 'Virtual data room',
    description:
      'Watermarked viewing, NDA gates, and page analytics for VaultHost deal rooms.',
    category: 'security',
    maturity: 'beta',
    pricing_model: 'paid_plan',
    plan_id: 'vdr-coneshare-starter',
    price_monthly_paise: 249900,
    install_kind: 'connector',
    connector_id: 'coneshare',
    homepage_url: '/portal/deal-room',
  },
] as const;

function seedAsListing(seed: FirstPartyListingSeed): MarketplaceListing {
  return {
    id: `seed:${seed.slug}`,
    slug: seed.slug,
    name: seed.name,
    tagline: seed.tagline,
    description: seed.description,
    category: seed.category,
    visibility: 'public',
    maturity: seed.maturity,
    pricing_model: seed.pricing_model,
    plan_id: seed.plan_id || null,
    price_monthly_paise: seed.price_monthly_paise,
    install_kind: seed.install_kind,
    connector_id: seed.connector_id || null,
    requires_review: false,
    status: seed.maturity === 'roadmap' ? 'draft' : 'published',
    homepage_url: seed.homepage_url || null,
    published_at: new Date().toISOString(),
    metadata: { first_party: true },
  };
}

export function listSeedListings(opts?: {
  category?: string;
  includeRoadmap?: boolean;
}): MarketplaceListing[] {
  return FIRST_PARTY_LISTINGS.filter((s) => {
    if (opts?.category && s.category !== opts.category) return false;
    if (!opts?.includeRoadmap && s.maturity === 'roadmap') return false;
    return true;
  }).map(seedAsListing);
}

export async function listPublishedListings(
  admin: SupabaseClient,
  opts?: { category?: string; q?: string }
): Promise<MarketplaceListing[]> {
  const seeds = listSeedListings({ category: opts?.category });
  let dbRows: MarketplaceListing[] = [];
  let tableReady = false;
  try {
    let q = admin
      .from('marketplace_listings')
      .select('*')
      .eq('status', 'published')
      .in('visibility', ['public', 'unlisted'])
      .order('name', { ascending: true })
      .limit(200);
    if (opts?.category) q = q.eq('category', opts.category);
    const { data, error } = await q;
    if (!error && data) {
      tableReady = true;
      dbRows = data as MarketplaceListing[];
    }
  } catch {
    /* table may not exist yet — seed-only */
  }

  const bySlug = new Map<string, MarketplaceListing>();
  if (!tableReady) {
    for (const s of seeds) bySlug.set(s.slug, s);
  }
  for (const row of dbRows) bySlug.set(row.slug, row);

  let out = Array.from(bySlug.values());
  if (opts?.q) {
    const needle = opts.q.toLowerCase();
    out = out.filter(
      (l) =>
        l.name.toLowerCase().includes(needle) ||
        l.slug.includes(needle) ||
        String(l.tagline || '')
          .toLowerCase()
          .includes(needle)
    );
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getListingBySlug(
  admin: SupabaseClient,
  slug: string
): Promise<MarketplaceListing | null> {
  const seed = FIRST_PARTY_LISTINGS.find((s) => s.slug === slug);
  if (seed) return seedAsListing(seed);
  try {
    const { data } = await admin
      .from('marketplace_listings')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    return (data as MarketplaceListing) || null;
  } catch {
    return null;
  }
}

/** Upsert first-party seeds into DB (admin/bootstrap). Idempotent. */
export async function syncFirstPartyListings(admin: SupabaseClient): Promise<{ upserted: number }> {
  let upserted = 0;
  for (const seed of FIRST_PARTY_LISTINGS) {
    const row = {
      slug: seed.slug,
      name: seed.name,
      tagline: seed.tagline,
      description: seed.description,
      category: seed.category,
      visibility: 'public',
      maturity: seed.maturity,
      pricing_model: seed.pricing_model,
      plan_id: seed.plan_id || null,
      price_monthly_paise: seed.price_monthly_paise,
      install_kind: seed.install_kind,
      connector_id: seed.connector_id || null,
      requires_review: false,
      status: seed.maturity === 'roadmap' ? 'draft' : 'published',
      homepage_url: seed.homepage_url || null,
      published_at: seed.maturity === 'roadmap' ? null : new Date().toISOString(),
      metadata: { first_party: true },
      updated_at: new Date().toISOString(),
    };
    const { error } = await admin.from('marketplace_listings').upsert(row, { onConflict: 'slug' });
    if (!error) upserted += 1;
  }
  return { upserted };
}
