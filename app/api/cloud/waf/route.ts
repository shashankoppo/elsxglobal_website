export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createUserScopedClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import {
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  WafPolicyError,
  createWafPolicy,
  deleteWafPolicy,
  getWafPolicy,
  listWafPolicies,
  updateWafPolicy,
} from '@/lib/edge';
import {
  ADAPTER_ABSENT,
  adapterProbe,
  backendCopy,
  catalogPlans,
  honestyCopy,
  mapPolicy,
  meterCopy,
} from '@/lib/waf/inventory';
import { customRulesFromMetadata } from '@/lib/waf/customRules';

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
    rules: policies.flatMap((policy) => policy.rules),
    stats: {
      totalPolicies: policies.length,
      adapter: 'not_attached',
      hits: null,
      blocked: null,
      requests: null,
    },
    catalog: { plans: catalogPlans() },
    backend: backendCopy(),
    adapter: { ...ADAPTER_ABSENT, ...probe, fleet: false },
    meters: meterCopy(),
    honesty: honestyCopy(),
  };
}

function policyError(error: unknown) {
  if (error instanceof WafPolicyError) {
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
    'WAF_ADAPTER_NOT_CONFIGURED',
    `A live WAF adapter is not attached. Nothing was ${action}. Rule hits and blocked-attack counts are not published.`,
    { status: 503 },
  );
}

async function deskGet(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read WAF policies.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'waf');
    if (unpaid) return unpaid;

    const { searchParams } = new URL(req.url);
    const policyKey = searchParams.get('id') || searchParams.get('policyId');
    const action = String(searchParams.get('action') || '').toLowerCase();

    if (action === 'analytics' || action === 'metrics' || action === 'hits' || action === 'attacks') {
      return fleetUnavailable('measured');
    }

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    let rows: Array<Record<string, unknown>>;
    try {
      rows = (await listWafPolicies(supabase, user.id, ownerIds)) as Array<Record<string, unknown>>;
    } catch (error) {
      return policyError(error);
    }
    const payload = listPayload(rows);

    if (policyKey) {
      try {
        const match = await getWafPolicy(supabase, user.id, policyKey, ownerIds);
        if (!match) return err('NOT_FOUND', 'WAF policy not found.', { status: 404 });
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
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a WAF policy.', { status: 401 });
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit WAF actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'inspect') {
      const id = String(body.id || body.policyId || '');
      const sampleUrl = String(body.url || '');
      if (!id) return err('BAD_REQUEST', 'Policy ID is required to inspect.', { status: 400 });
      if (!sampleUrl) return err('BAD_REQUEST', 'A sample URL is required to inspect.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const existing = await getWafPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return err('NOT_FOUND', 'WAF policy not found.', { status: 404 });
      const { inspectWithPreferredEngine } = await import('@/lib/waf/coraza');
      const mode = String((existing as { mode?: string }).mode || 'detect') === 'block' ? 'block' : 'detect';
      const decision = await inspectWithPreferredEngine({
        url: sampleUrl,
        userAgent: String(body.userAgent || ''),
        body: String(body.body || ''),
        mode,
        customRules: customRulesFromMetadata((existing as { metadata?: unknown }).metadata),
      });
      const status = String((existing as { status?: string }).status || 'draft');
      return ok({
        decision,
        mode,
        policyId: id,
        inventoryStatus: status,
        liveInspect: status === 'active',
        honesty:
          status === 'active'
            ? 'Active policies inspect public /c/ and /w/ requests on this deployment.'
            : 'This policy is not active. Live /c/ and /w/ skip it. Desk inspect still evaluates the stored mode.',
      });
    }

    if (
      action === 'push' ||
      action === 'deploy' ||
      action === 'enforce' ||
      action === 'analytics' ||
      action === 'metrics' ||
      action === 'hits' ||
      action === 'attacks'
    ) {
      return fleetUnavailable(action === 'push' || action === 'deploy' || action === 'enforce' ? 'enforced' : 'measured');
    }

    if (action === 'create' || action === 'create_policy') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create', { category: 'waf' });
      if (blocked) return blocked;
      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });

      const gateway = await gatewayOrContinue(
        user.id,
        'create',
        'network://waf/policies',
        { name: body.name, mode: body.mode ?? null, ruleset: body.ruleset ?? null },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        const policy = await createWafPolicy(supabase, {
          userId: created.ownerId,
          orgId: (user.app_metadata?.org_id as string) || null,
          name: String(body.name || ''),
          mode: body.mode as 'detect' | 'block' | undefined,
          ruleset: (body.ruleset as string) || undefined,
          targetDomain: (body.target_domain as string) || (body.targetDomain as string) || null,
        });
        return ok({
          status: 'executed',
          policy: mapPolicy(policy as Record<string, unknown>),
          message: 'The WAF policy was stored as active. /c/ and /w/ inspect it on this deployment. This is not a managed WAF fleet.',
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
      const existing = await getWafPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return err('NOT_FOUND', 'WAF policy not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(existing.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const policyOwnerId = String(existing.user_id || user.id);

      const gateway = await gatewayOrContinue(
        user.id,
        'update',
        `network://waf/policies/${id}`,
        { id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        const policy = await updateWafPolicy(supabase, policyOwnerId, id, {
          name: body.name,
          mode: body.mode,
          ruleset: body.ruleset,
          targetDomain: body.target_domain !== undefined ? body.target_domain : body.targetDomain,
          status: body.status,
          customRules: body.customRules,
          saveCustomRule: body.rule,
          deleteCustomRuleId: body.ruleId,
        });
        return ok({
          status: 'executed',
          policy: mapPolicy(policy as Record<string, unknown>),
          message: 'The WAF policy was updated. Active policies inspect /c/ and /w/ on this deployment.',
          gateway: gateway.result,
        });
      } catch (error) {
        return policyError(error);
      }
    }

    if (action === 'save_custom_rule' || action === 'delete_custom_rule') {
      const id = String(body.id || body.policyId || '');
      if (!id) return err('BAD_REQUEST', 'Policy ID is required to change a custom rule.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const existing = await getWafPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return err('NOT_FOUND', 'WAF policy not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(existing.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const policyOwnerId = String(existing.user_id || user.id);

      const gateway = await gatewayOrContinue(
        user.id,
        'update',
        `network://waf/policies/${id}`,
        { id, action },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        const policy = await updateWafPolicy(supabase, policyOwnerId, id, {
          saveCustomRule: action === 'save_custom_rule' ? body.rule || body : undefined,
          deleteCustomRuleId: action === 'delete_custom_rule' ? body.ruleId : undefined,
        });
        return ok({
          status: 'executed',
          policy: mapPolicy(policy as Record<string, unknown>),
          message:
            action === 'delete_custom_rule'
              ? 'The custom rule was removed. Active policies inspect /c/ and /w/ on this deployment.'
              : 'The custom rule was stored. Active policies inspect /c/ and /w/ on this deployment.',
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
      const existing = await getWafPolicy(supabase, user.id, id, ownerIds);
      if (!existing) return ok({ status: 'executed', message: 'WAF policy already deleted.' });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(existing.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const policyOwnerId = String(existing.user_id || user.id);

      const gateway = await gatewayOrContinue(
        user.id,
        'delete',
        `network://waf/policies/${id}`,
        { id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      try {
        await deleteWafPolicy(supabase, policyOwnerId, id);
        return ok({
          status: 'executed',
          message: 'WAF policy deleted. No live WAF adapter was attached.',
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
    return err('INTERNAL_ERROR', 'The WAF policy could not be updated.', { status: 500 });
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
    return err('INTERNAL_ERROR', 'The WAF policy could not be deleted.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.waf', { GET: deskGet, POST: deskPost, PATCH: deskPatch, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
