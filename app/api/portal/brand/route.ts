export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  publicBrandPayload,
  resolvePortalBrand,
  resolvePublicBrandBySlug,
} from '@/lib/reseller/brandContext';
import { updateOwnResellerBrand } from '@/lib/modules/reseller/brand';
import { DomainError } from '@/lib/modules/errors';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


/**
 * Portal brand chrome. Signed-in reads use getUser() and the user-scoped
 * client against a session brand view. Unauthenticated slug GET returns
 * public white-label fields only. Owner writes stay on the caller's row.
 */
async function deskGet(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  const slug = new URL(request.url).searchParams.get('slug');

  if (!error && auth.user) {
    try {
      const brand = publicBrandPayload(await resolvePortalBrand(supabase, auth.user.id));
      return NextResponse.json({ data: { brand }, error: null });
    } catch {
      return NextResponse.json({ error: 'Unable to load brand' }, { status: 500 });
    }
  }

  if (slug) {
    try {
      const brand = await resolvePublicBrandBySlug(supabase, slug);
      if (!brand) {
        return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
      }
      return NextResponse.json({ data: { brand: publicBrandPayload(brand) }, error: null });
    } catch {
      return NextResponse.json({ error: 'Unable to load brand' }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

async function deskPut(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const brand = await updateOwnResellerBrand(supabase, auth.user.id, {
      brand_logo_url: body.brand_logo_url != null ? String(body.brand_logo_url) : undefined,
      brand_support_email:
        body.brand_support_email != null ? String(body.brand_support_email) : undefined,
      brand_primary_color:
        body.brand_primary_color != null ? String(body.brand_primary_color) : undefined,
      brand_tagline: body.brand_tagline != null ? String(body.brand_tagline) : undefined,
      brand_website_url:
        body.brand_website_url != null ? String(body.brand_website_url) : undefined,
    });
    return NextResponse.json({ data: { brand }, error: null });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to save brand' }, { status: 500 });
  }
}

const handlers = withDeskEvents('portal.catalog', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
