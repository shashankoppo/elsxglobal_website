export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listPublishedListings } from '@/lib/marketplace';
import { assertAppEnabled } from '@/lib/apps';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const category = url.searchParams.get('category') || undefined;
  const q = url.searchParams.get('q') || undefined;
  try {
    // W1.3: published listings are public-read under RLS; no service_role
    const supabase = createUserScopedClient();
    const blocked = await assertAppEnabled(supabase, 'marketplace');
    if (blocked) return blocked;
    const listings = await listPublishedListings(supabase, { category, q });
    return NextResponse.json({ data: { listings }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load marketplace' }, { status: 500 });
  }
}
