export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getCatalogSyncSnapshot } from '@/lib/platform/sync-status';

/** Catalog snapshot. App upsert remains GET /api/platform/apps (existing service-role site). */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ data: getCatalogSyncSnapshot(), error: null });
}
