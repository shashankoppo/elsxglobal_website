export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { listUserRetainerLedgers } from '@/lib/billing/retainerHours';

/** GET — list current user's retainer hour ledgers */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = createServiceClient();
    const ledgers = await listUserRetainerLedgers(admin, auth.user.id);
    return NextResponse.json({
      data: ledgers.map((l) => ({
        ...l,
        remaining: Math.max(0, Number(l.hours_included) - Number(l.hours_used)),
      })),
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load retainer hours' }, { status: 500 });
  }
}
