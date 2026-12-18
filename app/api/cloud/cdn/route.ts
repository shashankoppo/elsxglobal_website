export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { blockIfUnpaidCreate } from '@/lib/billing/entitlement';
import { createCdnPolicy, listCdnPolicies } from '@/lib/edge';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // W1.3: user-scoped client — RLS + explicit user_id filter (no service_role)
  const policies = await listCdnPolicies(supabase, auth.user.id);
  return NextResponse.json({ data: { policies }, error: null });
}

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const blocked = await blockIfUnpaidCreate(auth.user, 'create', { category: 'cdn' });
  if (blocked) return blocked;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    domain?: string;
    origin_url?: string;
    cache_ttl_seconds?: number;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }

  try {
    const policy = await createCdnPolicy(supabase, {
      userId: auth.user.id,
      name: body.name,
      domain: body.domain,
      originUrl: body.origin_url,
      cacheTtlSeconds: body.cache_ttl_seconds,
    });
    return NextResponse.json({ data: { policy }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to create CDN policy' }, { status: 500 });
  }
}
