export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getEnabledPortalNav, listAppStates } from '@/lib/apps';
import { intersectEnabledApps } from '@/lib/portal/entitlements';
import { loadCustomerEntitlements } from '@/lib/portal/loadEntitlements';

export async function GET(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const persona = new URL(request.url).searchParams.get('persona') || undefined;
  try {
    const [nav, apps, entitled] = await Promise.all([
      getEnabledPortalNav(supabase, persona),
      listAppStates(supabase),
      loadCustomerEntitlements(supabase, auth.user.id),
    ]);
    const platformEnabled = apps.filter((app) => app.enabled).map((app) => app.id);
    const allowed = intersectEnabledApps(platformEnabled, entitled);
    return NextResponse.json({
      data: {
        nav: nav.filter((item) => allowed.has(item.appId)),
        apps: apps.filter((app) => allowed.has(app.id)).map((app) => ({
          id: app.id,
          name: app.name,
          manageHref: app.manageHref,
          settingsHref: app.settingsHref,
          maturity: app.maturity,
          category: app.category,
        })),
        entitled: Array.from(allowed),
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load apps' }, { status: 500 });
  }
}
