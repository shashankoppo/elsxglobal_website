export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getPublicStorefrontBySlug, RESELLER_SLUG_COOKIE } from '@/lib/modules/reseller/storefront';

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') || '';
  const storefront = await getPublicStorefrontBySlug(slug);
  if (!storefront) {
    return NextResponse.json({ error: 'Storefront not found' }, { status: 404 });
  }
  const res = NextResponse.json({ data: storefront, error: null });
  res.cookies.set(RESELLER_SLUG_COOKIE, storefront.slug, {
    path: '/',
    sameSite: 'lax',
    httpOnly: false,
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
