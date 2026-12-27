export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  listCustomerApiKeys,
  mintCustomerApiKey,
  revokeCustomerApiKey,
} from '@/lib/portal/customerApiKeys';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { ok: true as const, supabase, userId: data.user.id };
}

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const keys = await listCustomerApiKeys(auth.supabase, auth.userId);
    return NextResponse.json({ data: { keys }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load API keys' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  try {
    const minted = await mintCustomerApiKey(auth.supabase, auth.userId, String(body.name || ''));
    return NextResponse.json({
      data: { key: minted.key, secret: minted.secret },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'The API key was not saved' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Key id is required' }, { status: 400 });
  try {
    const removed = await revokeCustomerApiKey(auth.supabase, auth.userId, id);
    if (!removed) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    return NextResponse.json({ data: { ok: true }, error: null });
  } catch {
    return NextResponse.json({ error: 'The API key was not revoked' }, { status: 503 });
  }
}
