import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { publishBusEvent } from '@/lib/bus/eventBus';

export const dynamic = 'force-dynamic';

export async function POST() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const user = data.user;
  try {
    const admin = getServiceRoleClient();
    await publishBusEvent(admin, {
      channel: 'res.users',
      eventType: 'user.signup',
      modelId: 'res.users',
      recordId: user.id,
      actorUserId: user.id,
      payload: {
        email: user.email,
        name: user.user_metadata?.full_name || user.email,
        userId: user.id,
        source: 'signup',
      },
    });
  } catch {
    /* bus and automation tables exist after migration */
  }
  return NextResponse.json({ ok: true });
}
