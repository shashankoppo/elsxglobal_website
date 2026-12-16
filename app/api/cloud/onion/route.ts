export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { assertAppEnabled } from '@/lib/apps';
import { blockIfUnpaidCreate } from '@/lib/billing/entitlement';
import { getConnector } from '@/lib/modules/connectors';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createServiceClient();
  const blocked = await assertAppEnabled(admin, 'onion');
  if (blocked) return blocked;

  const { data } = await admin
    .from('onion_services')
    .select('*')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  return NextResponse.json({ data: { services: data || [] }, error: null });
}

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createServiceClient();
  const blocked = await assertAppEnabled(admin, 'onion');
  if (blocked) return blocked;

  const unpaid = await blockIfUnpaidCreate(auth.user, 'create', { category: 'privacy' });
  if (unpaid) return unpaid;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    target_service_id?: string;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }

  const connector = getConnector('tor-onion');
  const health = connector ? await connector.healthcheck() : { ok: false };
  const status = health.ok ? 'provisioning' : 'pending_manual';

  const { data, error: insErr } = await admin
    .from('onion_services')
    .insert({
      user_id: auth.user.id,
      name: body.name.trim(),
      target_service_id: body.target_service_id || null,
      status,
      provider: 'tor-onion',
      metadata: {
        honesty:
          'Requires Tor daemon on an infrastructure node. Not a claim of operating the Tor network.',
      },
    })
    .select('*')
    .single();

  if (insErr || !data) {
    return NextResponse.json({ error: 'Unable to create onion service' }, { status: 500 });
  }
  return NextResponse.json({ data: { service: data }, error: null });
}
