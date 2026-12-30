export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { assertAppEnabled } from '@/lib/apps';
import { blockIfUnpaidCreate } from '@/lib/billing/entitlement';
import { ok, err } from '@/lib/core/api-response';
import {
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {

  MAX_LIST_ROWS,
  MAX_OPEN_MAPPINGS,
  ONION_SELECT,
  backendCopy,
  catalogPlans,
  honestyCopy,
  isOpenMapping,
  isUuid,
  mapService,
  meterCopy,
  probeOnionAdapter,
  sanitizeServiceName,
  sanitizeTargetServiceId,
} from '@/lib/onion/inventory';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

async function sessionUser(req?: NextRequest) {
  const supabase = createUserScopedClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

async function listRows(supabase: ReturnType<typeof createUserScopedClient>, userIds: string[]) {
  return supabase
    .from('onion_services')
    .select(ONION_SELECT)
    .in('user_id', userIds)
    .order('created_at', { ascending: false })
    .limit(MAX_LIST_ROWS);
}

async function deskPayload(
  rows: Array<Record<string, unknown>>,
) {
  const services = rows.map((row) => mapService(row));
  const adapter = await probeOnionAdapter();
  return {
    services,
    stats: {
      total: services.length,
      open: services.filter((row) => isOpenMapping(row.inventoryStatus)).length,
      pendingManual: services.filter((row) => row.inventoryStatus === 'pending_manual').length,
      hostnameRecorded: services.filter((row) => row.hostnameRecorded).length,
      liveReachable: null,
    },
    catalog: { plans: catalogPlans() },
    backend: backendCopy(adapter),
    adapter,
    adapterTitle: adapter.title,
    adapterDetail: adapter.detail,
    meters: meterCopy(),
    honesty: honestyCopy(),
    fulfillment: {
      mode: 'staff',
      supportPath: '/portal/support',
    },
  };
}

async function deskGet(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read onion hosting requests.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'onion');
    if (unpaid) return unpaid;

    const blocked = await assertAppEnabled(supabase, 'onion');
    if (blocked) return blocked;

    const { searchParams } = new URL(req.url);
    const serviceId = searchParams.get('id') || searchParams.get('serviceId');

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const { data, error } = await listRows(supabase, ownerIds);
    if (error) {
      return err('ONION_INVENTORY_FAILED', 'Onion hosting inventory could not be loaded.', { status: 503 });
    }

    const payload = await deskPayload((data || []) as Array<Record<string, unknown>>);

    if (serviceId) {
      if (!isUuid(serviceId)) return err('BAD_REQUEST', 'Onion request id is not valid.', { status: 400 });
      const { data: match, error: matchError } = await supabase
        .from('onion_services')
        .select(ONION_SELECT)
        .in('user_id', ownerIds)
        .eq('id', serviceId)
        .maybeSingle();
      if (matchError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting detail could not be loaded.', { status: 503 });
      }
      if (!match) return err('NOT_FOUND', 'Onion hosting request not found.', { status: 404 });
      return ok({ ...payload, service: mapService(match as Record<string, unknown>) });
    }

    return ok(payload);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsed as Record<string, unknown>;
    const action = String(body.action || (body.name ? 'create' : '')).toLowerCase();

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change an onion hosting request.', { status: 401 });
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit onion actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    const blocked = await assertAppEnabled(supabase, 'onion');
    if (blocked) return blocked;

    if (body.onion_hostname !== undefined || body.onionHostname !== undefined) {
      return err(
        'BAD_REQUEST',
        'A .onion hostname is recorded by staff after fulfillment. This desk does not accept a customer-supplied hostname.',
        { status: 400 },
      );
    }

    if (body.status !== undefined && action !== 'disable') {
      return err(
        'BAD_REQUEST',
        'Onion request status is staff-controlled. Customers may disable a request from this desk.',
        { status: 400 },
      );
    }

    if (action === 'create' || action === 'request') {
      const unpaid = await blockIfUnpaidCreate(user, 'create', { category: 'privacy' });
      if (unpaid) return unpaid;
      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;

      const name = sanitizeServiceName(body.name);
      if (!name) return err('BAD_REQUEST', 'Service label must be 2–80 characters.', { status: 400 });

      const target = sanitizeTargetServiceId(body.target_service_id ?? body.targetServiceId);
      if (target === null) {
        return err('BAD_REQUEST', 'Target service id must be a UUID when provided.', { status: 400 });
      }

      const { data: existing, error: existingError } = await listRows(supabase, [ownerId]);
      if (existingError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting inventory could not be loaded.', { status: 503 });
      }
      const openCount = ((existing || []) as Array<Record<string, unknown>>)
        .map((row) => mapService(row))
        .filter((row) => isOpenMapping(row.inventoryStatus)).length;
      if (openCount >= MAX_OPEN_MAPPINGS) {
        return err(
          'ONION_MAPPING_LIMIT',
          'Onion Hosting Starter stores one open mapping on this account. Disable the current request or contact support before filing another.',
          { status: 409 },
        );
      }

      const { data, error: insErr } = await supabase
        .from('onion_services')
        .insert({
          user_id: ownerId,
          name,
          target_service_id: target || null,
          status: 'pending_manual',
          provider: 'tor-onion',
          metadata: {
            honesty:
              'Staff fulfill eligible onion mappings. Not a claim of operating the Tor network.',
          },
        })
        .select(ONION_SELECT)
        .single();

      if (insErr || !data) {
        return err('ONION_CREATE_FAILED', 'Unable to store the onion hosting request.', { status: 500 });
      }

      return ok({
        service: mapService(data as Record<string, unknown>),
        message:
          'The onion hosting request was stored as pending staff fulfillment. No .onion hostname was generated.',
      });
    }

    if (action === 'update') {
      const id = String(body.id || body.serviceId || '');
      if (!isUuid(id)) return err('BAD_REQUEST', 'Onion request id is required for update.', { status: 400 });

      const name = body.name === undefined ? undefined : sanitizeServiceName(body.name);
      if (body.name !== undefined && !name) {
        return err('BAD_REQUEST', 'Service label must be 2–80 characters.', { status: 400 });
      }

      const target = sanitizeTargetServiceId(
        body.target_service_id !== undefined ? body.target_service_id : body.targetServiceId,
      );
      if (
        (body.target_service_id !== undefined || body.targetServiceId !== undefined) &&
        target === null
      ) {
        return err('BAD_REQUEST', 'Target service id must be a UUID when provided.', { status: 400 });
      }

      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: current, error: currentError } = await supabase
        .from('onion_services')
        .select(`${ONION_SELECT}, user_id`)
        .in('user_id', ownerIds)
        .eq('id', id)
        .maybeSingle();
      if (currentError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting detail could not be loaded.', { status: 503 });
      }
      if (!current) return err('NOT_FOUND', 'Onion hosting request not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String((current as { user_id?: string }).user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const onionOwnerId = String((current as { user_id?: string }).user_id || user.id);

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (name) updates.name = name;
      if (body.target_service_id !== undefined || body.targetServiceId !== undefined) {
        updates.target_service_id = target || null;
      }
      if (Object.keys(updates).length === 1) {
        return err('BAD_REQUEST', 'Provide a service label or target service id to update.', { status: 400 });
      }

      const { data, error: updErr } = await supabase
        .from('onion_services')
        .update(updates)
        .eq('user_id', onionOwnerId)
        .eq('id', id)
        .select(ONION_SELECT)
        .maybeSingle();
      if (updErr || !data) {
        return err('ONION_UPDATE_FAILED', 'Unable to update the onion hosting request.', { status: 500 });
      }

      return ok({
        service: mapService(data as Record<string, unknown>),
        message: 'The onion hosting request was updated. Hostname and live status stay staff-controlled.',
      });
    }

    if (action === 'disable') {
      const id = String(body.id || body.serviceId || '');
      if (!isUuid(id)) return err('BAD_REQUEST', 'Onion request id is required to disable.', { status: 400 });

      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: current, error: currentError } = await supabase
        .from('onion_services')
        .select(`${ONION_SELECT}, user_id`)
        .in('user_id', ownerIds)
        .eq('id', id)
        .maybeSingle();
      if (currentError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting detail could not be loaded.', { status: 503 });
      }
      if (!current) return err('NOT_FOUND', 'Onion hosting request not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String((current as { user_id?: string }).user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const onionOwnerId = String((current as { user_id?: string }).user_id || user.id);

      const { data, error: updErr } = await supabase
        .from('onion_services')
        .update({ status: 'disabled', updated_at: new Date().toISOString() })
        .eq('user_id', onionOwnerId)
        .eq('id', id)
        .select(ONION_SELECT)
        .maybeSingle();
      if (updErr || !data) {
        return err('ONION_UPDATE_FAILED', 'Unable to disable the onion hosting request.', { status: 500 });
      }

      return ok({
        service: mapService(data as Record<string, unknown>),
        message:
          'The onion hosting request was disabled on this account. This does not tear down a Tor hidden service.',
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action || 'none'}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deskPatch(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ ...body, action: 'update' }),
    });
    return deskPost(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The onion hosting request could not be updated.', { status: 500 });
  }
}

const handlers = withDeskEvents('cloud.onion', { GET: deskGet, POST: deskPost, PATCH: deskPatch });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
