export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { getCatalogSyncSnapshot } from '@/lib/platform/sync-status';

/** Catalog snapshot. Staff only. App upsert remains GET /api/platform/apps. */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isStaffAdminFromAppMetadata(data.user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return NextResponse.json({ data: getCatalogSyncSnapshot(), error: null });
}
