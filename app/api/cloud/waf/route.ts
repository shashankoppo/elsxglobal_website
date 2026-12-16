export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { blockIfUnpaidCreate } from '@/lib/billing/entitlement';
import { createWafPolicy, listWafPolicies } from '@/lib/edge';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const admin = createServiceClient();
  const policies = await listWafPolicies(admin, auth.user.id);
  return NextResponse.json({ data: { policies }, error: null });
}

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const blocked = await blockIfUnpaidCreate(auth.user, 'create', { category: 'waf' });
  if (blocked) return blocked;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    mode?: 'detect' | 'block';
    ruleset?: string;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }

  try {
    const admin = createServiceClient();
    const policy = await createWafPolicy(admin, {
      userId: auth.user.id,
      name: body.name,
      mode: body.mode,
      ruleset: body.ruleset,
    });
    return NextResponse.json({ data: { policy }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to create WAF policy' }, { status: 500 });
  }
}
