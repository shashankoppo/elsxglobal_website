export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { modelChain } from '@/lib/ai/router';
import { captureServerAiEvent } from '@/lib/posthog-server';

export interface AIProvider {
  id: string;
  name: string;
  defaultModel: string;
  availableModels: string[];
  status: 'operational' | 'degraded' | 'maintenance';
  spend24h: number;
  rateLimitTpm: string;
  rateLimitRpm: string;
  cacheHitRate: number;
  p95LatencyMs: number;
}

export interface CacheEntry {
  hash: string;
  promptPreview: string;
  responsePreview: string;
  model: string;
  tokensSaved: number;
  costSavedUsd: number;
  timestamp: string;
}

const DEFAULT_PROVIDERS: AIProvider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    defaultModel: 'gpt-4o',
    availableModels: ['gpt-4o', 'gpt-4o-mini', 'o1-preview'],
    status: 'operational',
    spend24h: 0,
    rateLimitTpm: '2,500,000 TPM',
    rateLimitRpm: '10,000 RPM',
    cacheHitRate: 0,
    p95LatencyMs: 420,
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    defaultModel: 'claude-3-5-sonnet',
    availableModels: ['claude-3-5-sonnet', 'claude-3-opus', 'claude-3-haiku'],
    status: 'operational',
    spend24h: 0,
    rateLimitTpm: '1,200,000 TPM',
    rateLimitRpm: '4,000 RPM',
    cacheHitRate: 0,
    p95LatencyMs: 580,
  },
  {
    id: 'google',
    name: 'Google Vertex AI',
    defaultModel: 'gemini-2.0-flash',
    availableModels: ['gemini-2.0-flash', 'gemini-1.5-pro'],
    status: 'operational',
    spend24h: 0,
    rateLimitTpm: '4,000,000 TPM',
    rateLimitRpm: '15,000 RPM',
    cacheHitRate: 0,
    p95LatencyMs: 290,
  },
  {
    id: 'groq',
    name: 'Groq LPU',
    defaultModel: 'llama-3.3-70b',
    availableModels: ['llama-3.3-70b', 'mixtral-8x7b-32768'],
    status: 'operational',
    spend24h: 0,
    rateLimitTpm: '10,000,000 TPM',
    rateLimitRpm: '30,000 RPM',
    cacheHitRate: 0,
    p95LatencyMs: 85,
  },
];

let semanticCache: CacheEntry[] = [];
let providersLive = false;

export async function GET() {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (!user) {
      return err('UNAUTHORIZED', 'Authentication required to access AI Gateway', { status: 401 });
    }

    let providers: AIProvider[] = DEFAULT_PROVIDERS.map((p) => ({
      ...p,
      status: 'degraded',
      rateLimitTpm: 'not measured',
      rateLimitRpm: 'not measured',
      p95LatencyMs: 0,
    }));
    providersLive = false;
    try {
      const litellm = new LiteLLMClient();
      const modelsRes = await litellm.listModels();
      if (modelsRes.success && Array.isArray(modelsRes.data) && modelsRes.data.length > 0) {
        providersLive = true;
        const liveModelIds = modelsRes.data.map((m: { id: string }) => m.id);
        providers = DEFAULT_PROVIDERS.map((p) => ({
          ...p,
          availableModels: liveModelIds.slice(0, 8),
          status: 'operational',
        }));
      }
    } catch (e: unknown) {
      console.warn('[AI Gateway] LiteLLM list failed:', e instanceof Error ? e.message : e);
    }

    const totalSpend = providers.reduce((sum, p) => sum + p.spend24h, 0);
    const avgCacheHit = providers.reduce((sum, p) => sum + p.cacheHitRate, 0) / providers.length;

    return ok({
      stats: {
        activeModels: providers.reduce((acc, p) => acc + p.availableModels.length, 0),
        cacheHitRate: `${avgCacheHit.toFixed(1)}%`,
        tokens24h: '0',
        totalSpend24hUsd: totalSpend.toFixed(2),
        savingsUsd: '0.00',
        activeProviders: providers.filter(p => p.status === 'operational').length,
      },
      providers,
      cacheEntries: semanticCache,
      user: { id: user.id, email: user.email },
    });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (!user) {
      return err('UNAUTHORIZED', 'Authentication required for AI Gateway operations', { status: 401 });
    }

    const body = await req.json();
    const { action, prompt, model = 'gpt-4o', provider = 'openai', messages, options, intent } = body;
    const actorId = user.id;
    const tenantId = user.id;

    if (intent) {
      const result = await processActionIntent(intent as ActionIntent, options);
      return ok(result);
    }

    if (action === 'test_prompt' || action === 'completion' || action === 'chat') {
      const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockUnpaidCloudCreate(user);
      if (blocked) return blocked;

      const queryPrompt = prompt || (Array.isArray(messages) ? messages[messages.length - 1]?.content : typeof messages === 'string' ? messages : '');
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
      const chatMessages = Array.isArray(messages) && messages.length
        ? messages
        : [{ role: 'user' as const, content: String(queryPrompt) }];
      let lastError = 'No provider configured';
      // One trace per request (turn); every fallback attempt is a generation in it.
      const aiTraceId = crypto.randomUUID();
      const rawConversationId = body.conversation_id ?? body.conversationId;
      const aiSessionId =
        typeof rawConversationId === 'string' && /^[A-Za-z0-9\-_~.@()!':|]{1,200}$/.test(rawConversationId)
          ? rawConversationId
          : null;
      for (const candidate of chain) {
        const start = Date.now();
        const llmRes = await litellm.chat(candidate, chatMessages);
        const latencyMs = Date.now() - start;
        const text = llmRes.data?.choices?.[0]?.message?.content;
        captureServerAiEvent({
          distinctId: user.id,
          event: '$ai_generation',
          properties: {
            $ai_trace_id: aiTraceId,
            $ai_session_id: aiSessionId,
            $ai_span_name: 'ai_gateway_chat',
            $ai_model: candidate,
            $ai_provider: 'litellm',
            $ai_input: chatMessages,
            $ai_input_tokens: llmRes.data?.usage?.prompt_tokens,
            $ai_output_choices: text ? [{ role: 'assistant', content: text }] : [],
            $ai_output_tokens: llmRes.data?.usage?.completion_tokens,
            $ai_latency: latencyMs / 1000,
            $ai_stream: false,
            $ai_stop_reason: llmRes.data?.choices?.[0]?.finish_reason,
            $ai_is_error: !(llmRes.success && text),
            ...(llmRes.success && text ? {} : { $ai_error: (llmRes.error || 'Empty completion').slice(0, 300) }),
            requested_model: model,
            requested_provider: provider,
            fell_back: candidate !== model,
          },
        });
        if (llmRes.success && text) {
          const usage = llmRes.data?.usage;
          return ok({
            cached: false,
            latencyMs,
            model: candidate,
            requestedModel: model,
            provider,
            fellBack: candidate !== model,
            tokensUsed: usage?.total_tokens ?? null,
            response: text,
            providersLive,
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
      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_developer'],
        },
        targetService: 'ai_gateway',
        actionVerb: 'purge_cache',
        resourceUri: `ai_gateway://cache/all`,
        parameters: { target: body.target || 'all' },
        idempotencyKey: `ai_purge_${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        semanticCache = [];
        return ok({ message: 'Global AI semantic cache purged successfully.', gateway: gatewayResult });
      }

      return ok(gatewayResult, { status: 202 });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (!user) {
      return err('UNAUTHORIZED', 'Authentication required', { status: 401 });
    }

    semanticCache = [];
    return ok({ message: 'Semantic cache cleared successfully.' });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}
