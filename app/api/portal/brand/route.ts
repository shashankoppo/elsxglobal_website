export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { resolvePortalBrand } from '@/lib/reseller/brandContext';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = createServiceClient();
    const brand = await resolvePortalBrand(admin, auth.user.id);
    return NextResponse.json({ data: { brand }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load brand' }, { status: 500 });
  }
}
