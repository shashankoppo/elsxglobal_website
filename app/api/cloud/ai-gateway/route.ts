export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { modelChain } from '@/lib/ai/router';
import {
  AI_KEY_SCOPE,
  AI_USAGE_PRODUCT,
  MAX_AI_KEYS,
  fulfillmentHint,
  isUuid,
  mapPublicKey,
  mintApiKey,
  playgroundCopy,
  publicChatNote,
  rollupUsage,
  runtimeCopy,
  sanitizeKeyName,
  supportLine,
  type UsageRow,
} from '@/lib/ai/gatewayDesk';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';
import { resolveCloudCreateOwnerId } from '@/lib/portal/cloudDeskAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const KEY_SELECT = 'id, name, key_prefix, scopes, is_active, last_used_at, created_at';

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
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
    targetService: 'ai_gateway',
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

function hasAiScope(scopes: unknown): boolean {
  return Array.isArray(scopes) && scopes.map(String).includes(AI_KEY_SCOPE);
}

async function loadRuntime() {
  const litellm = new LiteLLMClient();
  const probe = await litellm.probeRuntime();
  const runtime = runtimeCopy(probe);
  let models: string[] = [];
  if (runtime.operational) {
    const listed = await litellm.listModels();
    if (listed.success && Array.isArray(listed.data)) {
      models = listed.data.map((row) => String(row.id || '').trim()).filter(Boolean).slice(0, 40);
    } else if (Array.isArray(probe.modelsSample)) {
      models = probe.modelsSample.slice(0, 40);
    }
  }
  return { probe, runtime, models, playground: playgroundCopy(runtime.operational && models.length > 0) };
}

async function loadUsage(
  supabase: ReturnType<typeof createServerClient>,
  ownerIds: string[],
  sinceIso: string,
) {
  const { data, error } = await supabase
    .from('usage_records')
    .select('quantity, unit_price_paise, amount_paise, created_at')
    .in('user_id', ownerIds)
    .eq('product_type', AI_USAGE_PRODUCT)
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return { rollup: rollupUsage(null, false), records: [] as UsageRow[] };
  const rows = (data || []) as UsageRow[];
  return {
    rollup: rollupUsage(rows, true),
    records: rows.slice(0, 20).map((row) => ({
      quantity: Number(row.quantity || 0),
      unit_price_paise: Number(row.unit_price_paise || 0),
      amount_paise:
        row.amount_paise == null ? Number(row.quantity || 0) * Number(row.unit_price_paise || 0) : Number(row.amount_paise),
      created_at: row.created_at || null,
    })),
  };
}

async function loadKeys(supabase: ReturnType<typeof createServerClient>, ownerIds: string[]) {
  const { data, error } = await supabase
    .from('api_keys')
    .select(KEY_SELECT)
    .in('user_id', ownerIds)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return { keys: [], error: true };
  const keys = (data || []).filter((row) => hasAiScope(row.scopes)).map(mapPublicKey);
  return { keys, error: false };
}

async function loadFulfillmentHints(supabase: ReturnType<typeof createServerClient>, ownerIds: string[]) {
  const { data, error } = await supabase
    .from('hosting_services')
    .select('id, plan_id, status, specs_json')
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) return [];
  return (data || [])
    .map((row) => {
      const hint = fulfillmentHint(row.specs_json);
      if (!hint) return null;
      return {
        serviceId: row.id,
        planId: row.plan_id || null,
        status: row.status || null,
        hint,
      };
    })
    .filter(Boolean);
}

async function deskGet(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to open the AI gateway desk.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'ai');
    if (unpaid) return unpaid;
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'ai')) {
      return err('FORBIDDEN', 'VaultAI license is not active', { status: 403 });
    }

    const { runtime, models, playground } = await loadRuntime();
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const ownerIds = await listAccessibleOwnerIds(supabase, user.id);
    const [usage24h, usageMonth, keyState, fulfillment] = await Promise.all([
      loadUsage(supabase, ownerIds, since24h),
      loadUsage(supabase, ownerIds, monthStart.toISOString()),
      loadKeys(supabase, ownerIds),
      loadFulfillmentHints(supabase, ownerIds),
    ]);

    const chat = publicChatNote();
    return ok({
      runtime,
      playground,
      models,
      keys: keyState.keys,
      keysError: keyState.error ? 'Gateway keys could not be read.' : null,
      fulfillmentHints: fulfillment,
      spend: {
        last24h: {
          tokens: usage24h.rollup.tokens,
          spendPaise: usage24h.rollup.spendPaise,
          spendInr: usage24h.rollup.spendPaise == null ? null : usage24h.rollup.spendPaise / 100,
          recordCount: usage24h.rollup.recordCount,
          available: usage24h.rollup.available,
          detail: usage24h.rollup.detail,
        },
        monthToDate: {
          tokens: usageMonth.rollup.tokens,
          spendPaise: usageMonth.rollup.spendPaise,
          spendInr: usageMonth.rollup.spendPaise == null ? null : usageMonth.rollup.spendPaise / 100,
          recordCount: usageMonth.rollup.recordCount,
          available: usageMonth.rollup.available,
          detail: usageMonth.rollup.detail,
        },
        recent: usageMonth.records,
      },
      stats: {
        keyCount: keyState.keys.length,
        modelCount: models.length,
        tokens24h: usage24h.rollup.tokens,
        spend24hPaise: usage24h.rollup.spendPaise,
      },
      sessionApi: chat.sessionApi,
      publicChatPath: chat.publicChatPath,
      publicChatNote: chat.detail,
      honesty:
        'LiteLLM is optional and is not in the default 9-service stack. This desk does not publish cache hit rates, fake provider health, or simulated completions.',
    });
  } catch {
    return err('INTERNAL_ERROR', `AI gateway status could not be loaded. ${supportLine()}`, { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsed as Record<string, unknown>;
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to use the AI gateway desk.', { status: 401 });
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'ai')) {
      return err('FORBIDDEN', 'VaultAI license is not active', { status: 403 });
    }

    if (body.intent) {
      return err(
        'BAD_REQUEST',
        'Submit AI gateway actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 },
      );
    }

    const action = String(body.action || '');
    const options = (body.options || {}) as GatewayOptions;

    if (action === 'create_key') {
      const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockUnpaidCloudCreate(user, { category: 'ai_services' });
      if (blocked) return blocked;

      const name = sanitizeKeyName(body.name);
      if (!name) {
        return err('BAD_REQUEST', 'Key name must be 1–64 letters, numbers, spaces, dots, underscores, or hyphens.', {
          status: 400,
        });
      }

      const created = await resolveCloudCreateOwnerId(
        supabase,
        user.id,
        body.owner_id != null ? String(body.owner_id) : null,
      );
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;
      const listed = await loadKeys(supabase, [ownerId]);
      if (listed.error) return err('PERSIST_FAILED', 'Gateway keys could not be read.', { status: 503 });
      if (listed.keys.length >= MAX_AI_KEYS) {
        return err('CONFLICT', `This account already has ${MAX_AI_KEYS} active gateway keys.`, { status: 409 });
      }

      const gate = await gatewayOrContinue(user.id, 'create_key', `ai_gateway://keys/${name}`, { name }, options);
      if (gate.pending) return gate.pending;

      const minted = mintApiKey();
      const tenantId = ownerId;
      const { data: inserted, error: insertError } = await supabase
        .from('api_keys')
        .insert({
          user_id: ownerId,
          tenant_id: tenantId,
          name,
          key_hash: minted.hash,
          key_prefix: minted.prefix,
          scopes: [AI_KEY_SCOPE],
          is_active: true,
        })
        .select(KEY_SELECT)
        .single();
      if (insertError || !inserted) {
        return err('PERSIST_FAILED', 'The gateway key was not saved.', { status: 503 });
      }

      return ok({
        key: mapPublicKey(inserted),
        secret: minted.secret,
        shownOnce: true,
        warning: 'Copy this secret now. It is stored as a hash and will not be shown again.',
        gateway: gate.result,
      });
    }

    if (action === 'revoke_key') {
      const id = String(body.keyId || body.id || '');
      if (!isUuid(id)) return err('BAD_REQUEST', 'Key ID is required.', { status: 400 });

      const ownerIds = await listAccessibleOwnerIds(supabase, user.id);
      const { data: owned, error: ownedError } = await supabase
        .from('api_keys')
        .select(`${KEY_SELECT}, user_id`)
        .eq('id', id)
        .in('user_id', ownerIds)
        .maybeSingle();
      if (ownedError) return err('PERSIST_FAILED', 'Gateway keys could not be read.', { status: 503 });
      if (!owned || !hasAiScope(owned.scopes)) return err('NOT_FOUND', 'Gateway key not found.', { status: 404 });
      const keyOwner = String((owned as { user_id?: string }).user_id || user.id);
      const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
      if (!(await callerMayOperateCloudOwner(supabase, user.id, keyOwner))) {
        return err('FORBIDDEN', 'Operator seat required to revoke this key.', { status: 403 });
      }

      const gate = await gatewayOrContinue(user.id, 'revoke_key', `ai_gateway://keys/${id}`, { keyId: id }, options);
      if (gate.pending) return gate.pending;

      const { error: revokeError } = await supabase
        .from('api_keys')
        .update({ is_active: false })
        .eq('id', id)
        .eq('user_id', keyOwner);
      if (revokeError) return err('PERSIST_FAILED', 'The gateway key was not revoked.', { status: 503 });

      return ok({ revoked: true, keyId: id, gateway: gate.result });
    }

    if (action === 'retrieve' || action === 'rag') {
      const query = String(body.query || body.prompt || '').trim();
      if (!query) return err('BAD_REQUEST', 'A retrieval query is required.', { status: 400 });
      const { retrieveTenantKnowledge } = await import('@/lib/ai/tenantRag');
      const docs = Array.isArray(body.documents)
        ? (body.documents as Array<{ id?: string; title?: string; body?: string }>)
            .filter((doc) => doc && doc.id && doc.body)
            .map((doc) => ({ id: String(doc.id), title: String(doc.title || doc.id), body: String(doc.body) }))
        : [];
      const ragOwner = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (ragOwner.error) return err('FORBIDDEN', ragOwner.error, { status: 403 });
      try {
        const retrieved = await retrieveTenantKnowledge({
          query,
          tenantId: ragOwner.ownerId,
          documents: docs,
        });
        return ok(retrieved);
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'Retrieval did not return hits. A failed retrieve does not invent neighbors.', {
          status: 503,
        });
      }
    }

    if (action === 'test_prompt' || action === 'completion' || action === 'chat') {
      const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockUnpaidCloudCreate(user, { category: 'ai_services' });
      if (blocked) return blocked;

      const prompt = body.prompt;
      const messages = body.messages;
      const queryPrompt =
        (typeof prompt === 'string' && prompt) ||
        (Array.isArray(messages) ? String((messages[messages.length - 1] as { content?: string })?.content || '') : '') ||
        (typeof messages === 'string' ? messages : '');
      if (!queryPrompt.trim()) {
        return err('BAD_REQUEST', 'Prompt or messages are required.', { status: 400 });
      }

      const { runtime, models, playground } = await loadRuntime();
      if (!playground.available) {
        return err('UPSTREAM_UNAVAILABLE', playground.detail, { status: 503 });
      }

      const requested = String(body.model || models[0] || '').trim();
      if (!requested) {
        return err('BAD_REQUEST', 'A model id from the live probe is required.', { status: 400 });
      }

      const gate = await gatewayOrContinue(
        user.id,
        action,
        `ai_gateway://session/${requested}`,
        { model: requested, prompt: queryPrompt.slice(0, 500) },
        options,
      );
      if (gate.pending) return gate.pending;

      const provider = String(body.provider || 'openai');
      const chain = modelChain(provider, requested).filter((candidate) => models.includes(candidate) || candidate === requested);
      const litellm = new LiteLLMClient();
      const chatMessages =
        Array.isArray(messages) && messages.length
          ? messages
          : [{ role: 'user' as const, content: String(queryPrompt) }];

      if (body.stream === true) {
        if (!process.env.LITELLM_BASE_URL) {
          return err('UPSTREAM_UNAVAILABLE', playground.detail, { status: 503 });
        }
        const streamed = await litellm.chatStream(requested, chatMessages);
        if (!streamed.success || !streamed.data?.body) {
          return err('UPSTREAM_UNAVAILABLE', 'The AI runtime did not start a stream.', { status: 503 });
        }
        const { NextResponse } = await import('next/server');
        return new NextResponse(streamed.data.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
          },
        });
      }

      for (const candidate of chain.length ? chain : [requested]) {
        const start = Date.now();
        const llmRes = await litellm.chat(candidate, chatMessages);
        const latencyMs = Date.now() - start;
        const text = llmRes.data?.choices?.[0]?.message?.content;
        if (llmRes.success && text) {
          const usage = llmRes.data?.usage;
          const tokens = Number(usage?.total_tokens || 0);
          if (tokens > 0) {
            try {
              const { recordUsage } = await import('@/lib/orchestration/usageMeter');
              const { resolveMeterUnitPricePaise } = await import('@/lib/orchestration/meterRates');
              // Real Supabase client is structurally wider than MeterSupabase (PostgREST thenables).
              const meterOwner = await resolveCloudCreateOwnerId(supabase, user.id, null);
              await recordUsage(getServiceRoleClient() as never, {
                userId: meterOwner.error ? user.id : meterOwner.ownerId,
                productType: AI_USAGE_PRODUCT,
                quantity: tokens,
                unit: 'tokens',
                unitPricePaise: resolveMeterUnitPricePaise('ai_tokens'),
              });
            } catch (meterErr) {
              console.warn(
                '[AI Gateway] meter write failed:',
                meterErr instanceof Error ? meterErr.message : meterErr,
              );
            }
          }
          return ok({
            cached: false,
            latencyMs,
            model: candidate,
            requestedModel: requested,
            fellBack: candidate !== requested,
            tokensUsed: usage?.total_tokens ?? null,
            response: text,
            runtime,
            gateway: gate.result,
          });
        }
      }

      return err(
        'UPSTREAM_UNAVAILABLE',
        'No model returned a completion. A failed route does not invent an answer.',
        { status: 503 },
      );
    }

    if (action === 'purge_cache') {
      return err(
        'FORBIDDEN',
        'Semantic cache purge is not a self-serve customer action. Cache is not a measured product surface on this desk.',
        { status: 403 },
      );
    }

    return err('BAD_REQUEST', `Unsupported action: ${action || '(missing)'}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', `AI gateway request failed. ${supportLine()}`, { status: 500 });
  }
}

const handlers = withDeskEvents('desk.ai-gateway', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
