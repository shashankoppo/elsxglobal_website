import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { callerCloudDeskRole, listCloudDeskOwnerIds } from '@/lib/portal/cloudDeskAccess';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { zeroTrustEntitled } from '@/lib/zerotrust/entitlement';
import { manageZeroTrust, READ_ACTIONS, ZtError } from '@/lib/zerotrust/manage';
import { loadDesk } from '@/lib/zerotrust/store';
import { invalidateAccessCache } from '@/lib/zerotrust/runtime';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

type Auth = Extract<Awaited<ReturnType<typeof requireAuth>>, { ok: true }>;

async function scope(auth: Auth, requested: string | null) {
  const owners = await listCloudDeskOwnerIds(auth.supabase, auth.userId);
  if (!owners.includes(auth.userId)) owners.unshift(auth.userId);
  const { data } = await auth.supabase.auth.getUser();
  const user = data.user || {};
  let owner = requested && owners.includes(requested) ? requested : '';
  if (!owner) {
    owner = auth.userId;
    if (!(await zeroTrustEntitled(user, owner))) {
      for (const candidate of owners) {
        if (candidate !== auth.userId && (await zeroTrustEntitled(user, candidate))) {
          owner = candidate;
          break;
        }
      }
    }
  }
  const role = await callerCloudDeskRole(auth.supabase, auth.userId, owner);
  return { owner, owners, canEdit: role === 'owner' || role === 'operator', entitled: Boolean(role) && (await zeroTrustEntitled(user, owner)) };
}

async function deskGet(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  try {
    const s = await scope(auth, new URL(request.url).searchParams.get('owner'));
    if (!s.entitled) return ok({ entitled: false, checkout: '/vaulthost/pricing?category=tunnels' });
    return ok({ entitled: true, owner: s.owner, owners: s.owners, canEdit: s.canEdit, desk: await loadDesk(s.owner) });
  } catch {
    return err('UNAVAILABLE', 'Zero Trust could not be loaded. Try again shortly.', { status: 503 });
  }
}

async function deskPost(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  if (!consumeRateLimit(`zt-manage:${auth.userId}`, { limit: 90, windowMs: 60_000 }).ok) {
    return err('RATE_LIMITED', 'Too many changes. Try again in a minute.', { status: 429 });
  }
  try {
    const s = await scope(auth, typeof body.owner === 'string' ? body.owner : null);
    if (!s.entitled) return err('PAYMENT_REQUIRED', 'Zero Trust needs a tunnel, WAF, or server plan.', { status: 402 });
    const readOnly = READ_ACTIONS.has(String(body.action));
    if (!s.canEdit && !readOnly) return err('FORBIDDEN', 'An operator seat is required to change Zero Trust.', { status: 403 });
    const result = await manageZeroTrust(s.owner, auth.user.email || auth.userId, body);
    if (!readOnly) invalidateAccessCache();
    return ok({ result, desk: readOnly ? undefined : await loadDesk(s.owner) });
  } catch (e) {
    if (e instanceof ZtError) return err('ZT_ERROR', e.message, { status: e.status });
    return err('UNAVAILABLE', 'The change was not saved. Try again shortly.', { status: 503 });
  }
}

const handlers = withDeskEvents('desk.access', withDeskEvents('desk.zt-overview', { GET: deskGet, POST: deskPost }));
export const GET = handlers.GET;
export const POST = handlers.POST;
