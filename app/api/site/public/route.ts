export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { loadSiteSettingsRow, toPublicSiteSettings } from '@/lib/site/siteSettings';
import { ttlCache } from '@/lib/core/ttlCache';

const loadCached = ttlCache(async () => {
  const row = await loadSiteSettingsRow();
  if (!row) throw new Error('site settings unavailable');
  return row;
}, 30_000);

export async function GET() {
  const row = await loadCached().catch(() => null);
  return NextResponse.json(toPublicSiteSettings(row), {
    headers: { 'Cache-Control': row ? 'public, max-age=30, stale-while-revalidate=120' : 'no-store' },
  });
}
