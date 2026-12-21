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

export interface AIProviderStatus {
  id: string;
  name: string;
  status: 'operational' | 'degraded' | 'unavailable';
  availableModels: string[];
  note: string;
}

export async function GET() {
  try {
    const supabase = createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (!user) {
      return err('UNAUTHORIZED', 'Authentication required to access AI Gateway', { status: 401 });
    }

    let providersLive = false;
    let models: string[] = [];
    let proxyNote = 'LiteLLM proxy not reached. Set LITELLM_BASE_URL and LITELLM_MASTER_KEY in Admin → Provisioning.';

    try {
      const litellm = new LiteLLMClient();
      const modelsRes = await litellm.listModels();
      if (modelsRes.success && Array.isArray(modelsRes.data) && modelsRes.data.length > 0) {
        providersLive = true;
        models = modelsRes.data.map((m: { id: string }) => m.id).slice(0, 40);
        proxyNote = 'LiteLLM proxy reachable. Completions use configured upstream models only.';
      } else if (modelsRes.error) {
        proxyNote = `LiteLLM responded without models: ${String(modelsRes.error).slice(0, 160)}`;
      }
    } catch (e: unknown) {
      console.warn('[AI Gateway] LiteLLM list failed:', e instanceof Error ? e.message : e);
    }

    const providers: AIProviderStatus[] = [
      {
        id: 'litellm',
        name: 'LiteLLM proxy',
        status: providersLive ? 'operational' : 'unavailable',
        availableModels: models,
        note: proxyNote,
      },
    ];

    let tokens24h: number | null = null;
    let spend24hPaise: number | null = null;
    try {
      const admin = getServiceRoleClient();
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data: rows } = await admin
        .from('usage_records')
        .select('quantity, unit_price_paise, created_at')
        .eq('user_id', user.id)
        .eq('product_type', 'ai_tokens')
        .gte('created_at', since);
      if (Array.isArray(rows) && rows.length > 0) {
        tokens24h = rows.reduce((s, r) => s + Number((r as { quantity?: number }).quantity || 0), 0);
        spend24hPaise = rows.reduce((s, r) => {
          const q = Number((r as { quantity?: number }).quantity || 0);
          const p = Number((r as { unit_price_paise?: number }).unit_price_paise || 0);
          return s + q * p;
        }, 0);
      } else {
        tokens24h = 0;
        spend24hPaise = 0;
      }
    } catch {
      tokens24h = null;
      spend24hPaise = null;
    }

    const publicOpenAiBase =
      (process.env.NEXT_PUBLIC_AI_OPENAI_BASE_URL || process.env.AI_OPENAI_PUBLIC_BASE_URL || '')
        .trim()
        .replace(/\/+$/, '') || null;

    return ok({
      stats: {
        providersLive,
        modelCount: models.length,
        tokens24h,
        spend24h: spend24hPaise != null ? spend24hPaise / 100 : null,
        spend24hPaise,
        cacheHitRate: null,
        note:
          tokens24h === null
            ? 'Usage rollup unavailable; meters still write on successful chat.'
            : '24h ai_tokens rollup from usage_records.',
      },
      providers,
      models,
      sessionApi: '/api/cloud/ai-gateway',
      publicOpenAiBase,
      publicOpenAiBaseNote: publicOpenAiBase
        ? 'OpenAI-compatible base is configured. Authenticate with a platform or LiteLLM virtual key.'
        : 'No public OpenAI-compatible host is mounted yet. Set NEXT_PUBLIC_AI_OPENAI_BASE_URL or use the portal playground.',
      user: { id: user.id, email: user.email },
    });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', 'Unable to load AI gateway status', {
      status: 500,
      details: { message: errorMsg.slice(0, 200) },
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (!user) {
      return err('UNAUTHORIZED', 'Authentication required for AI Gateway operations', { status: 401 });
    }

    const body = await req.json();
    const {
      action,
      prompt,
      model = 'gpt-4o',
      provider = 'openai',
      messages,
      options,
      intent,
    } = body;
    const actorId = user.id;
    const tenantId = user.id;

    if (intent) {
      const result = await processActionIntent(intent as ActionIntent, options);
      return ok(result);
    }

    if (action === 'test_prompt' || action === 'completion' || action === 'chat') {
      const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockUnpaidCloudCreate(user, { category: 'ai_services' });
      if (blocked) return blocked;

      const queryPrompt =
        prompt ||
        (Array.isArray(messages)
          ? messages[messages.length - 1]?.content
          : typeof messages === 'string'
            ? messages
            : '');
      if (!queryPrompt) {
        return err('BAD_REQUEST', 'Prompt or messages are required.', { status: 400 });
      }

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_developer'],
        },
        targetService: 'ai_gateway',
        actionVerb: action,
        resourceUri: `ai_gateway://${provider}/${model}`,
        parameters: { model, provider, prompt: String(queryPrompt).slice(0, 500) },
        idempotencyKey: `ai_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status !== 'executed') {
        return ok(gatewayResult, { status: 202 });
      }

      const chain = modelChain(String(provider), String(model));
      const litellm = new LiteLLMClient();
      const chatMessages =
        Array.isArray(messages) && messages.length
          ? messages
          : [{ role: 'user' as const, content: String(queryPrompt) }];
      let lastError = 'No provider configured';
      for (const candidate of chain) {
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
              await recordUsage(getServiceRoleClient() as never, {
                userId: user.id,
                productType: 'ai_tokens',
                quantity: tokens,
                unit: 'tokens',
                unitPricePaise: resolveMeterUnitPricePaise('ai_tokens'),
              });
            } catch (meterErr) {
              console.warn(
                '[AI Gateway] meter write failed:',
                meterErr instanceof Error ? meterErr.message : meterErr
              );
            }
          }
          return ok({
            cached: false,
            latencyMs,
            model: candidate,
            requestedModel: model,
            provider,
            fellBack: candidate !== model,
            tokensUsed: usage?.total_tokens ?? null,
            response: text,
            providersLive: true,
            gateway: gatewayResult,
          });
        }
        lastError = llmRes.error || lastError;
      }

      return err(
        'UPSTREAM_UNAVAILABLE',
        'No model returned a completion. Set LITELLM_BASE_URL and LITELLM_MASTER_KEY. A failed route does not invent an answer.',
        { status: 503, details: { lastError: lastError.slice(0, 300) } }
      );
    }

    if (action === 'purge_cache') {
      return err(
        'FORBIDDEN',
        'Semantic cache purge is not a self-serve customer action. Cache is not a measured product surface yet.',
        { status: 403 }
      );
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', 'AI gateway request failed', {
      status: 500,
      details: { message: errorMsg.slice(0, 200) },
    });
  }
}
