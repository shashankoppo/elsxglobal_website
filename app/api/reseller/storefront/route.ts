export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import {
  lookupPublicStorefrontBySlug,
  publicStorefrontErrorMessage,
  publicStorefrontHttpStatus,
  RESELLER_SLUG_COOKIE,
} from '@/lib/modules/reseller/storefront';

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') || '';
  const lookup = await lookupPublicStorefrontBySlug(slug);
  const status = publicStorefrontHttpStatus(lookup.gate);
  if (status !== 200 || !lookup.storefront) {
    return NextResponse.json(
      { data: null, error: publicStorefrontErrorMessage(lookup.gate), code: lookup.gate },
      { status }
    );
  }
  const res = NextResponse.json({ data: lookup.storefront, error: null, code: lookup.gate });
  res.cookies.set(RESELLER_SLUG_COOKIE, lookup.storefront.slug, {
    path: '/',
    sameSite: 'lax',
    httpOnly: false,
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
