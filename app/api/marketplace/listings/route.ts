export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { listPublishedListings } from '@/lib/marketplace';
import { assertAppEnabled } from '@/lib/apps';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const category = url.searchParams.get('category') || undefined;
  const q = url.searchParams.get('q') || undefined;
  try {
    const admin = createServiceClient();
    const blocked = await assertAppEnabled(admin, 'marketplace');
    if (blocked) return blocked;
    const listings = await listPublishedListings(admin, { category, q });
    return NextResponse.json({ data: { listings }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load marketplace' }, { status: 500 });
  }
}
