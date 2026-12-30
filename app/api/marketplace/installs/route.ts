export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  installListing,
  uninstallListing,
  listUserInstallsEnriched,
} from '@/lib/marketplace';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

async function deskPost(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    slug?: string;
    action?: string;
    org_id?: string;
    config?: Record<string, unknown>;
  };
  const slug = String(body.slug || '').trim();
  if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });

  const admin = createServiceClient();
  if (body.action === 'uninstall') {
    const result = await uninstallListing(admin, { userId: auth.user.id, slug });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status || 400 }
      );
    }
    return NextResponse.json({ data: { install: result.install }, error: null });
  }

  const result = await installListing(admin, {
    userId: auth.user.id,
    slug,
    orgId: body.org_id || null,
    config: body.config,
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, checkout: result.checkoutHint },
      { status: result.status || 400 }
    );
  }
  return NextResponse.json({ data: { install: result.install }, error: null });
}

const handlers = withDeskEvents('desk.integration-apps', { POST: deskPost });

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // W1.3: user-scoped install listing with listing metadata
  const installs = await listUserInstallsEnriched(supabase, auth.user.id);
  return NextResponse.json({ data: { installs }, error: null });
}

export async function POST(request: Request) {
  return handlers.POST!(request);
}
