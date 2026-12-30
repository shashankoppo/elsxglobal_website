export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  hasAdminPermission,
  isStaffAdminFromAppMetadata,
  resolveAdminRoleFromAppMetadata,
} from '@/lib/billing/adminPrivilege';
import {
  listAppStates,
  setAppEnabled,
  syncPlatformApps,
} from '@/lib/apps';

async function requireStaff() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user || !isStaffAdminFromAppMetadata(auth.user)) {
    return null;
  }
  return auth.user;
}

export async function GET() {
  try {
    const staff = await requireStaff();
    if (!staff) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const admin = createServiceClient();
    await syncPlatformApps(admin);
    const apps = await listAppStates(admin);
    return NextResponse.json({ data: { apps }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to list apps' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!hasAdminPermission(resolveAdminRoleFromAppMetadata(staff), 'admin.site_settings')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    enabled?: boolean;
  };
  if (!body.id || typeof body.enabled !== 'boolean') {
    return NextResponse.json({ error: 'id and enabled required' }, { status: 400 });
  }
  try {
    const admin = createServiceClient();
    const app = await setAppEnabled(admin, body.id, body.enabled);
    if (!app) return NextResponse.json({ error: 'Unknown app' }, { status: 404 });
    return NextResponse.json({ data: { app }, error: null });
  } catch (e: unknown) {
    console.error('[platform/apps]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Unable to update app' }, { status: 500 });
  }
}
