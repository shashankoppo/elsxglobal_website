export const dynamic = 'force-dynamic';

import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


async function deskGet() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  const [{ data: rows, error: listError }, unread] = await Promise.all([
    session
      .from('notifications')
      .select('id, type, title, message, read, severity, href, created_at')
      .eq('user_id', data.user.id)
      .order('created_at', { ascending: false })
      .limit(200),
    session
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', data.user.id)
      .eq('read', false),
  ]);

  if (listError) {
    return err('NOTIFICATIONS', 'Notifications could not be loaded', { status: 500 });
  }

  return ok({
    notifications: rows || [],
    unreadCount: typeof unread.count === 'number' ? unread.count : 0,
  });
}

async function deskPatch(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 });
  }

  const markAll = Boolean(body.all);
  const id = typeof body.id === 'string' ? body.id : '';
  if (!markAll && !id) {
    return err('BAD_REQUEST', 'id or all is required', { status: 400 });
  }

  const nextRead = body.read === false ? false : true;
  if (markAll && nextRead === false) {
    return err('BAD_REQUEST', 'Mark unread requires a single id', { status: 400 });
  }

  let query = session.from('notifications').update({ read: nextRead }).eq('user_id', data.user.id);
  if (!markAll) query = query.eq('id', id);
  const { error: updateError } = await query;
  if (updateError) {
    return err('NOTIFICATIONS', 'Notification could not be updated', { status: 500 });
  }
  return ok({ updated: true });
}

const handlers = withDeskEvents('desk.alerts', { GET: deskGet, PATCH: deskPatch });
export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
