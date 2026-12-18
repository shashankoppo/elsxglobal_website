export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getEnabledPortalNav, listAppStates } from '@/lib/apps';

export async function GET(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const persona = new URL(request.url).searchParams.get('persona') || undefined;
  try {
    // W1.3: user-scoped reads (catalog sync remains admin/cron — see Discovered)
    const [nav, apps] = await Promise.all([
      getEnabledPortalNav(supabase, persona),
      listAppStates(supabase),
    ]);
    return NextResponse.json({
      data: {
        nav,
        apps: apps.filter((a) => a.enabled).map((a) => ({
          id: a.id,
          name: a.name,
          manageHref: a.manageHref,
          settingsHref: a.settingsHref,
          maturity: a.maturity,
          category: a.category,
        })),
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load apps' }, { status: 500 });
  }
}
