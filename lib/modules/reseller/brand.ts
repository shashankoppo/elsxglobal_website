import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export type ResellerBrandKit = {
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
};

export async function updateResellerBrand(
  admin: SupabaseClient,
  opts: { resellerId: string; userId?: string } & Partial<ResellerBrandKit>
): Promise<ResellerBrandKit> {
  const patch: Record<string, unknown> = {};
  if (opts.brand_logo_url !== undefined) {
    const v = (opts.brand_logo_url || '').trim();
    if (v && !/^https:\/\//i.test(v)) {
      throw new DomainError('validation', 'Logo URL must be https://', 400);
    }
    patch.brand_logo_url = v || null;
  }
  if (opts.brand_support_email !== undefined) {
    const v = (opts.brand_support_email || '').trim().toLowerCase();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      throw new DomainError('validation', 'Support email is invalid', 400);
    }
    patch.brand_support_email = v || null;
  }
  if (opts.brand_primary_color !== undefined) {
    const v = (opts.brand_primary_color || '').trim();
    if (v && !/^#[0-9A-Fa-f]{6}$/.test(v)) {
      throw new DomainError('validation', 'Primary color must be #RRGGBB', 400);
    }
    patch.brand_primary_color = v || null;
  }
  if (opts.brand_tagline !== undefined) {
    patch.brand_tagline = (opts.brand_tagline || '').trim().slice(0, 160) || null;
  }
  if (opts.brand_website_url !== undefined) {
    const v = (opts.brand_website_url || '').trim();
    if (v && !/^https:\/\//i.test(v)) {
      throw new DomainError('validation', 'Website URL must be https://', 400);
    }
    patch.brand_website_url = v || null;
  }
  if (!Object.keys(patch).length) {
    throw new DomainError('validation', 'No brand fields to update', 400);
  }

  let query = admin.from('resellers').update(patch).eq('id', opts.resellerId);
  if (opts.userId) query = query.eq('user_id', opts.userId);
  const { data, error } = await query
    .select(
      'brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url'
    )
    .maybeSingle();

  if (error || !data) throw new DomainError('validation', 'Brand kit was not saved', 503);
  return data as ResellerBrandKit;
}

/** Owner write: resolve the caller's reseller row, ignore any other reseller id. */
export async function updateOwnResellerBrand(
  client: SupabaseClient,
  userId: string,
  patch: Partial<ResellerBrandKit>
): Promise<ResellerBrandKit> {
  const { data: owned } = await client
    .from('resellers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (!owned?.id) {
    throw new DomainError('scope_denied', 'Brand kit is only available to the reseller owner', 403);
  }

  return updateResellerBrand(client, {
    resellerId: String(owned.id),
    userId,
    ...patch,
  });
}
