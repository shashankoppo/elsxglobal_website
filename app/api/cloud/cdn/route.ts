export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createUserScopedClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  CdnPolicyError,
  createCdnPolicy,
  deleteCdnPolicy,
  getCdnPolicy,
  listCdnPolicies,
  updateCdnPolicy,
} from '@/lib/edge';
import {

  ADAPTER_ABSENT,
  adapterProbe,
  backendCopy,
  catalogPlans,
  honestyCopy,
  mapPolicy,
  meterCopy,
} from '@/lib/cdn/inventory';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

async function sessionUser(req?: NextRequest) {
  const supabase = createUserScopedClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
    targetService: 'network',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function listPayload(rows: Array<Record<string, unknown>>) {
  const policies = rows.map((row) => mapPolicy(row));
  const probe = adapterProbe();
  return {
    policies,
    stats: {
      totalPolicies: policies.length,
      adapter: 'not_attached',
      cacheHitRate: null,
      pops: null,
      bandwidthBytes: null,
    },
    catalog: { plans: catalogPlans() },
    backend: backendCopy(),
    adapter: { ...ADAPTER_ABSENT, ...probe, fleet: false },
    meters: meterCopy(),
    honesty: honestyCopy(),
  };
}

function policyError(error: unknown) {
  if (error instanceof CdnPolicyError) {
    const status =
      error.code === 'BAD_REQUEST'
        ? 400
        : error.code === 'NOT_FOUND'
          ? 404
          : error.code === 'CONFLICT'
            ? 409
            : 503;
    return err(error.code, error.message, { status });
  }
  return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
}

function fleetUnavailable(action: string) {
  return err(
    'CDN_ADAPTER_NOT_CONFIGURED',
    `A live CDN adapter is not attached. Nothing was ${action}. Cache hit rates and PoP maps are not published.`,
    { status: 503 },
  );
}

async function deskGet(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read CDN policies.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'cdn');
    if (unpaid) return unpaid;

    const { searchParams } = new URL(req.url);
    const policyKey = searchParams.get('id') || searchParams.get('policyId');
    const action = String(searchParams.get('action') || '').toLowerCase();

    if (action === 'analytics' || action === 'metrics' || action === 'pops') {
      return fleetUnavailable('measured');
    }

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    let rows: Array<Record<string, unknown>>;
    try {
      rows = (await listCdnPolicies(supabase, user.id, ownerIds)) as Array<Record<string, unknown>>;
    } catch (error) {
      return policyError(error);
    }
    const payload = listPayload(rows);

    if (policyKey) {
      try {
        const match = await getCdnPolicy(supabase, user.id, policyKey, ownerIds);
        if (!match) return err('NOT_FOUND', 'CDN policy not found.', { status: 404 });
        return ok({
          ...payload,
          policy: mapPolicy(match as Record<string, unknown>),
        });
      } catch (error) {
        return policyError(error);
      }
    }

    return ok(payload);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    const body = parsed as Record<string, unknown>;
    const action = String(body.action || (body.name ? 'create' : '')).toLowerCase();
    const options = (body.options || {}) as GatewayOptions;

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a CDN policy.', { status: 401 });
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit CDN actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'purge' || action === 'invalidate') {
      const id = String(body.id || body.policyId || '');
      if (!id) return err('BAD_REQUEST', 'Policy ID is required to purge.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const existing = await getCdnPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return err('NOT_FOUND', 'CDN policy not found.', { status: 404 });
      const { purgeCdnCache } = await import('@/lib/cdn/originProxy');
      purgeCdnCache(id);
      return ok({ purged: true, id });
    }

    if (
      action === 'push' ||
      action === 'deploy' ||
      action === 'analytics' ||
      action === 'metrics'
    ) {
      return fleetUnavailable(
        action === 'push' || action === 'deploy' ? 'pushed' : 'measured',
      );
    }

    if (action === 'create' || action === 'create_policy') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create', { category: 'cdn' });
      if (blocked) return blocked;
      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });

      const gateway = await gatewayOrContinue(
        user.id,
        'create',
        'network://cdn/policies',
        { name: body.name, domain: body.domain ?? null, originUrl: body.origin_url ?? body.originUrl ?? null },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        const policy = await createCdnPolicy(supabase, {
          userId: created.ownerId,
          orgId: (user.app_metadata?.org_id as string) || null,
          name: String(body.name || ''),
          domain: (body.domain as string) || null,
          originUrl: (body.origin_url as string) || (body.originUrl as string) || null,
          cacheTtlSeconds: (body.cache_ttl_seconds as number) ?? (body.cacheTtlSeconds as number),
        });
        return ok({
          status: 'executed',
          policy: mapPolicy(policy as Record<string, unknown>),
          message: 'The CDN policy was stored. No live CDN adapter is attached.',
          gateway: gateway.result,
          adapter: { ...ADAPTER_ABSENT, ...adapterProbe(), fleet: false },
        });
      } catch (error) {
        return policyError(error);
      }
    }

    if (action === 'update' || action === 'update_policy') {
      const id = String(body.id || body.policyId || '');
      if (!id) return err('BAD_REQUEST', 'Policy ID is required for update.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const existing = await getCdnPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return err('NOT_FOUND', 'CDN policy not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String((existing as { user_id?: string }).user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const policyOwnerId = String((existing as { user_id?: string }).user_id || user.id);

      const gateway = await gatewayOrContinue(
        user.id,
        'update',
        `network://cdn/policies/${id}`,
        { id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        const policy = await updateCdnPolicy(supabase, policyOwnerId, id, {
          name: body.name,
          domain: body.domain,
          originUrl: body.origin_url !== undefined ? body.origin_url : body.originUrl,
          cacheTtlSeconds: body.cache_ttl_seconds !== undefined ? body.cache_ttl_seconds : body.cacheTtlSeconds,
          status: body.status,
        });
        return ok({
          status: 'executed',
          policy: mapPolicy(policy as Record<string, unknown>),
          message: 'The CDN policy was updated. No live CDN adapter is attached.',
          gateway: gateway.result,
        });
      } catch (error) {
        return policyError(error);
      }
    }

    if (action === 'delete' || action === 'delete_policy') {
      const id = String(body.id || body.policyId || '');
      if (!id) return err('BAD_REQUEST', 'Policy ID is required for deletion.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const existing = await getCdnPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return ok({ status: 'executed', message: 'CDN policy already deleted.' });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String((existing as { user_id?: string }).user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const policyOwnerId = String((existing as { user_id?: string }).user_id || user.id);

      const gateway = await gatewayOrContinue(
        user.id,
        'delete',
        `network://cdn/policies/${id}`,
        { id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        await deleteCdnPolicy(supabase, policyOwnerId, id);
        return ok({
          status: 'executed',
          message: 'CDN policy deleted. No live CDN adapter was attached.',
          gateway: gateway.result,
        });
      } catch (error) {
        return policyError(error);
      }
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
    return err('INTERNAL_ERROR', 'The CDN policy could not be updated.', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('policyId') || body.id || body.policyId || '');
    if (!id) return err('BAD_REQUEST', 'Policy ID is required for deletion.', { status: 400 });
    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ action: 'delete', id, options: body.options }),
    });
    return deskPost(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The CDN policy could not be deleted.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.cache', { GET: deskGet, POST: deskPost, PATCH: deskPatch, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
