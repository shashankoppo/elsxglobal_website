/**
 * Marketplace install lifecycle — binds listing → user entitlement / order.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getListingBySlug } from '@/lib/marketplace/catalog';
import {
  enableFailedMessage,
  entitlementRequiredMessage,
} from '@/lib/marketplace/honesty';
import type { MarketplaceInstall, MarketplaceListing } from '@/lib/marketplace/types';
import { getPlan } from '@/lib/platform/plan-registry';

export type InstallResult =
  | { ok: true; install: MarketplaceInstall; checkoutHint?: string }
  | { ok: false; error: string; checkoutHint?: string; status?: number };

async function userHasPlanEntitlement(
  admin: SupabaseClient,
  userId: string,
  planId: string
): Promise<boolean> {
  const plan = getPlan(planId);
  const { data: orders } = await admin
    .from('hosting_orders')
    .select('id, plan_id, status')
    .eq('user_id', userId)
    .in('status', ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'])
    .limit(100);
  if (!orders?.length) return false;
  if (orders.some((o) => String(o.plan_id) === planId)) return true;
  if (plan?.category) {
    return orders.some((o) => getPlan(String(o.plan_id || ''))?.category === plan.category);
  }
  return false;
}

export async function installListing(
  admin: SupabaseClient,
  input: {
    userId: string;
    slug: string;
    orgId?: string | null;
    config?: Record<string, unknown>;
  }
): Promise<InstallResult> {
  const listing = await getListingBySlug(admin, input.slug);
  if (!listing || listing.status !== 'published') {
    return { ok: false, error: 'Listing not available', status: 404 };
  }
  if (listing.maturity === 'roadmap') {
    return { ok: false, error: 'Listing is roadmap-only', status: 400 };
  }

  if (listing.pricing_model === 'paid_plan' && listing.plan_id) {
    const entitled = await userHasPlanEntitlement(admin, input.userId, listing.plan_id);
    if (!entitled) {
      return {
        ok: false,
        error: entitlementRequiredMessage(listing.plan_id),
        checkoutHint: `/vaulthost/pricing?plan=${encodeURIComponent(listing.plan_id)}`,
        status: 402,
      };
    }
  }

  if (listing.pricing_model === 'private_offer') {
    return {
      ok: false,
      error: 'This listing requires an accepted private offer. Contact sales.',
      checkoutHint: '/contact',
      status: 402,
    };
  }

  const listingId = listing.id.startsWith('seed:')
    ? await ensureDbListingId(admin, listing)
    : listing.id;

  if (!listingId) {
    return { ok: false, error: 'Unable to resolve listing id', status: 500 };
  }

  const row = {
    listing_id: listingId,
    user_id: input.userId,
    org_id: input.orgId || null,
    status: 'active' as const,
    config: input.config || {},
    installed_at: new Date().toISOString(),
    uninstalled_at: null,
  };

  const { data, error } = await admin
    .from('marketplace_installs')
    .upsert(row, { onConflict: 'listing_id,user_id' })
    .select('*')
    .single();

  if (error || !data) {
    console.warn('[marketplace.install]', error?.message);
    return { ok: false, error: enableFailedMessage(), status: 500 };
  }

  return { ok: true, install: data as MarketplaceInstall };
}

async function ensureDbListingId(
  admin: SupabaseClient,
  listing: MarketplaceListing
): Promise<string | null> {
  const { syncFirstPartyListings, getListingBySlug: get } = await import('@/lib/marketplace/catalog');
  await syncFirstPartyListings(admin);
  const refreshed = await get(admin, listing.slug);
  if (refreshed && !refreshed.id.startsWith('seed:')) return refreshed.id;
  try {
    const { data } = await admin
      .from('marketplace_listings')
      .select('id')
      .eq('slug', listing.slug)
      .maybeSingle();
    return data?.id ? String(data.id) : null;
  } catch {
    return null;
  }
}

export async function uninstallListing(
  admin: SupabaseClient,
  input: { userId: string; slug: string }
): Promise<InstallResult> {
  const listing = await getListingBySlug(admin, input.slug);
  if (!listing) return { ok: false, error: 'Listing not found', status: 404 };

  let listingId = listing.id;
  if (listingId.startsWith('seed:')) {
    const { data } = await admin
      .from('marketplace_listings')
      .select('id')
      .eq('slug', listing.slug)
      .maybeSingle();
    if (!data?.id) return { ok: false, error: 'Install not found', status: 404 };
    listingId = String(data.id);
  }

  const { data, error } = await admin
    .from('marketplace_installs')
    .update({
      status: 'uninstalled',
      uninstalled_at: new Date().toISOString(),
    })
    .eq('listing_id', listingId)
    .eq('user_id', input.userId)
    .select('*')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: disableFailedMessage(), status: 404 };
  }
  return { ok: true, install: data as MarketplaceInstall };
}

export type EnrichedInstall = MarketplaceInstall & {
  listing?: {
    slug: string;
    name: string;
    tagline?: string | null;
    maturity?: string;
    homepage_url?: string | null;
    category?: string;
  } | null;
};

export async function listUserInstalls(
  admin: SupabaseClient,
  userId: string
): Promise<MarketplaceInstall[]> {
  const enriched = await listUserInstallsEnriched(admin, userId);
  return enriched.map(({ listing: _listing, ...row }) => row);
}

/** Active installs with listing metadata for portal Modules UX. */
export async function listUserInstallsEnriched(
  admin: SupabaseClient,
  userId: string
): Promise<EnrichedInstall[]> {
  const joined = await admin
    .from('marketplace_installs')
    .select(
      '*, marketplace_listings ( slug, name, tagline, maturity, homepage_url, category )'
    )
    .eq('user_id', userId)
    .neq('status', 'uninstalled')
    .order('installed_at', { ascending: false })
    .limit(200);

  if (!joined.error && joined.data) {
    return (joined.data as Array<Record<string, unknown>>).map((row) => {
      const listingJoin = row.marketplace_listings as
        | EnrichedInstall['listing']
        | EnrichedInstall['listing'][]
        | null;
      const listing = Array.isArray(listingJoin) ? listingJoin[0] || null : listingJoin;
      const { marketplace_listings: _join, ...rest } = row;
      return { ...(rest as unknown as MarketplaceInstall), listing: listing || null };
    });
  }

  // Fallback when embed join unavailable
  const { data, error } = await admin
    .from('marketplace_installs')
    .select('*')
    .eq('user_id', userId)
    .neq('status', 'uninstalled')
    .order('installed_at', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return (data as MarketplaceInstall[]).map((row) => ({ ...row, listing: null }));
}

export function disableFailedMessage(): string {
  return 'Disable failed or module was not enabled.';
}
