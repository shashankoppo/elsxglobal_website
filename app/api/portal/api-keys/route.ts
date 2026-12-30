export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {

  listCustomerApiKeys,
  mintCustomerApiKey,
  revokeCustomerApiKey,
  rotateCustomerApiKey,
} from '@/lib/portal/customerApiKeys';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { ok: true as const, supabase, userId: data.user.id };
}

async function deskGet() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const { listAccessibleOwnerIds } = await import('@/lib/portal/serviceAccess');
    const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId);
    const keys = await listCustomerApiKeys(auth.supabase, auth.userId, ownerIds);
    return NextResponse.json({ data: { keys }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load API keys' }, { status: 503 });
  }
}

async function deskPost(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as { name?: string; scopes?: unknown };
  try {
    const { resolveCloudCreateOwnerId } = await import('@/lib/portal/cloudDeskAccess');
    const created = await resolveCloudCreateOwnerId(auth.supabase, auth.userId, null);
    if (created.error) return NextResponse.json({ error: created.error }, { status: 403 });
    const minted = await mintCustomerApiKey(auth.supabase, created.ownerId, String(body.name || ''), body.scopes);
    return NextResponse.json({
      data: { key: minted.key, secret: minted.secret },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'The API key was not saved' }, { status: 503 });
  }
}

async function deskPatch(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as { id?: string; action?: string };
  const id = String(body.id || new URL(request.url).searchParams.get('id') || '');
  if (!id) return NextResponse.json({ error: 'Key id is required' }, { status: 400 });
  if (body.action && body.action !== 'rotate') {
    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  }
  try {
    const { listAccessibleOwnerIds } = await import('@/lib/portal/serviceAccess');
    const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
    const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId);
    const { data: existing } = await auth.supabase
      .from('api_keys')
      .select('id, user_id')
      .eq('id', id)
      .in('user_id', ownerIds)
      .maybeSingle();
    if (!existing) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    const keyOwner = String(existing.user_id || auth.userId);
    if (!(await callerMayOperateCloudOwner(auth.supabase, auth.userId, keyOwner))) {
      return NextResponse.json({ error: 'Operator seat required to rotate this key' }, { status: 403 });
    }
    const rotated = await rotateCustomerApiKey(auth.supabase, keyOwner, id);
    if (!rotated) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    return NextResponse.json({
      data: { key: rotated.key, secret: rotated.secret },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'The API key was not rotated' }, { status: 503 });
  }
}

async function deskDelete(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Key id is required' }, { status: 400 });
  try {
    const { listAccessibleOwnerIds } = await import('@/lib/portal/serviceAccess');
    const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
    const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId);
    const { data: existing } = await auth.supabase
      .from('api_keys')
      .select('id, user_id')
      .eq('id', id)
      .in('user_id', ownerIds)
      .maybeSingle();
    if (!existing) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    const keyOwner = String(existing.user_id || auth.userId);
    if (!(await callerMayOperateCloudOwner(auth.supabase, auth.userId, keyOwner))) {
      return NextResponse.json({ error: 'Operator seat required to revoke this key' }, { status: 403 });
    }
    const removed = await revokeCustomerApiKey(auth.supabase, keyOwner, id);
    if (!removed) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    return NextResponse.json({ data: { ok: true }, error: null });
  } catch {
    return NextResponse.json({ error: 'The API key was not revoked' }, { status: 503 });
  }
}

const handlers = withDeskEvents('desk.api-tokens', {
  GET: deskGet,
  POST: deskPost,
  PATCH: deskPatch,
  DELETE: deskDelete,
});
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
