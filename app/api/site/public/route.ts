export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { loadSiteSettingsRow, toPublicSiteSettings } from '@/lib/site/siteSettings';

export async function GET() {
  const row = await loadSiteSettingsRow();
  return NextResponse.json(toPublicSiteSettings(row));
}
