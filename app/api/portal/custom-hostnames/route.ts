export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { lookupPlatformAddresses } from '@/lib/hostnames/dns';
import { platformHostname } from '@/lib/hostnames/names';
import {
  checkHostname,
  createHostname,
  deleteHostname,
  listHostnames,
  updateHostname,
} from '@/lib/hostnames/store';

async function deskGet() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const listed = await listHostnames(auth.supabase, auth.userId);
  if ('error' in listed && listed.error) return err('UNAVAILABLE', listed.error, { status: listed.status || 503 });
  const platformHost = platformHostname();
  const platformAddresses = await lookupPlatformAddresses().catch(() => [] as string[]);
  return ok({
    resources: listed.resources,
    events: listed.events,
    platformHost,
    cnameTarget: platformHost,
    platformAddresses,
    issuance: 'This deployment records DNS and TLS. It does not mint certificates.',
  });
}

async function deskPost(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const action = String(body.action || 'create');

  if (action === 'create') {
    const created = await createHostname(auth.supabase, auth.userId, {
      hostname: body.hostname,
      origin: body.origin,
      environment: body.environment,
    });
    if ('error' in created && created.error) {
      return err(created.status === 409 ? 'CONFLICT' : created.status === 400 ? 'BAD_REQUEST' : 'UNAVAILABLE', created.error, {
        status: created.status || 400,
      });
    }
    return ok({ resource: created.resource, probe: created.probe });
  }

  const id = String(body.id || '');
  if (!id) return err('BAD_REQUEST', 'Hostname id is required.', { status: 400 });

  if (action === 'check') {
    if (!consumeRateLimit(`hostname-check:${auth.userId}`, { limit: 12, windowMs: 60_000 }).ok) {
      return err('TOO_MANY_REQUESTS', 'Wait a moment before checking again.', { status: 429 });
    }
    const checked = await checkHostname(auth.supabase, auth.userId, id);
    if ('error' in checked && checked.error) {
      return err(checked.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE', checked.error, { status: checked.status || 503 });
    }
    return ok({ resource: checked.resource, probe: checked.probe });
  }

  if (action === 'disable' || action === 'enable' || action === 'settings') {
    const updated = await updateHostname(auth.supabase, auth.userId, id, {
      origin: action === 'settings' ? body.origin : undefined,
      environment: action === 'settings' ? body.environment : undefined,
      status: action === 'disable' ? 'disabled' : action === 'enable' ? 'pending' : undefined,
    });
    if ('error' in updated && updated.error) {
      return err(updated.status === 404 ? 'NOT_FOUND' : updated.status === 400 ? 'BAD_REQUEST' : 'UNAVAILABLE', updated.error, {
        status: updated.status || 400,
      });
    }
    return ok({ resource: updated.resource, probe: 'probe' in updated ? updated.probe : undefined });
  }

  return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
}

async function deskDelete(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const id = String(new URL(req.url).searchParams.get('id') || '');
  if (!id) return err('BAD_REQUEST', 'Hostname id is required.', { status: 400 });
  const removed = await deleteHostname(auth.supabase, auth.userId, id);
  if ('error' in removed && removed.error) {
    return err(removed.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE', removed.error, { status: removed.status || 503 });
  }
  return ok({ deleted: true });
}

const handlers = withDeskEvents('desk.custom-hostnames', {
  GET: deskGet,
  POST: deskPost,
  DELETE: deskDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
