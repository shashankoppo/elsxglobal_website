import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAppDefinition } from '@/lib/apps/registry';
import { isAppEnabled } from '@/lib/apps/state';

/** Fail closed only when app is explicitly disabled in platform_apps. Missing row → defaultEnabled. */
export async function assertAppEnabled(
  admin: SupabaseClient,
  appId: string
): Promise<NextResponse | null> {
  const def = getAppDefinition(appId);
  if (!def) {
    return NextResponse.json({ error: `Unknown app: ${appId}` }, { status: 500 });
  }
  const enabled = await isAppEnabled(admin, appId);
  if (!enabled) {
    return NextResponse.json(
      { error: `App “${def.name}” is disabled on this deployment.`, app: appId },
      { status: 403 }
    );
  }
  return null;
}

export function pathMatchesAppPrefix(pathname: string, prefixes: string[] | undefined): boolean {
  if (!prefixes?.length) return false;
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
