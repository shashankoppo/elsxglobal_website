export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { authenticateAgentApiKey, logAgentApiUsage } from '@/lib/ai/agents/api-auth';
import {
  circuitAllows,
  recordCircuitFailure,
  recordCircuitSuccess,
  withAgentCapacity,
} from '@/lib/ai/agents/capacity';
import { resolveLiveModelPool, sanitizePublicInferenceError } from '@/lib/ai/agents/model-pool';
import { runAgentTurn } from '@/lib/ai/agents';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


/**
 * POST /api/v1/ai/chat/completions
 * OpenAI-compatible edge for API keys.
 * - Default: LiteLLM proxy completion (multi-model pool + circuit breaker)
 * - Header x-vaulthost-agent: mesh → runs multi-agent supervisor instead
 */
async function deskPost(req: NextRequest) {
  const auth = await authenticateAgentApiKey(req);
  if (!auth) {
    return NextResponse.json(
      { error: { message: 'Invalid API key', type: 'invalid_request_error' } },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const lastUser = [...messages]
    .reverse()
    .find((m: { role?: string }) => m.role === 'user');
  const userContent =
    typeof lastUser?.content === 'string'
      ? lastUser.content
      : Array.isArray(lastUser?.content)
        ? lastUser.content.map((c: { text?: string }) => c.text || '').join(' ')
        : String(body.prompt || '').trim();

  const useAgentMesh =
    req.headers.get('x-vaulthost-agent') === 'mesh' ||
    body.vaulthost_agent === 'mesh' ||
    body.agent === true;

  try {
    if (useAgentMesh) {
      if (!userContent) {
        await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 400, req);
        return NextResponse.json(
          { error: { message: 'messages with a user turn are required', type: 'invalid_request_error' } },
          { status: 400 }
        );
      }

      const supabaseAdmin = getServiceRoleClient();
      const result = await runAgentTurn({
        persona: 'portal',
        userMessage: userContent.slice(0, 4000),
        history: messages
          .filter((m: { role?: string }) => m.role === 'user' || m.role === 'assistant')
          .slice(-24)
          .map((m: { role?: string; content?: string }) => ({
            role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
            content: String(m.content || '').slice(0, 4000),
          })),
        model: typeof body.model === 'string' ? body.model : undefined,
        enableMcp: true,
        ctx: {
          persona: 'portal',
          userId: auth.userId,
          email: null,
          isAdmin: false,
          supabaseAdmin,
          supabaseUser: null,
          requestId: crypto.randomUUID(),
        },
      });

      await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 200, req);
      return NextResponse.json({
        id: `chatcmpl_${result.requestId}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: result.model || body.model || 'vaulthost-agent-mesh',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: result.reply },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        vaulthost: {
          agentId: result.agentId,
          toolsUsed: result.toolsUsed,
          plan: result.plan,
          groundedSources: result.groundedSources,
          sessionId: result.sessionId,
          providerLive: result.providerLive,
        },
      });
    }

    if (!process.env.LITELLM_BASE_URL) {
      await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 503, req);
      return NextResponse.json(
        { error: { message: 'AI runtime is not configured', type: 'api_error' } },
        { status: 503 }
      );
    }

    const models = await resolveLiveModelPool(
      typeof body.model === 'string' ? body.model : undefined
    );
    const litellm = new LiteLLMClient();

    if (body.stream === true) {
      const model = models[0];
      if (!model) {
        return NextResponse.json(
          { error: { message: 'No live model is available', type: 'api_error' } },
          { status: 503 }
        );
      }
      const streamed = await litellm.chatStream(
        model,
        messages.length ? messages : [{ role: 'user', content: userContent }],
        {
          temperature: typeof body.temperature === 'number' ? body.temperature : 0.3,
          max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : 1200,
        }
      );
      if (!streamed.success || !streamed.data?.body) {
        await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 503, req);
        return NextResponse.json(
          { error: { message: sanitizePublicInferenceError(streamed.error || 'Stream unavailable'), type: 'api_error' } },
          { status: 503 }
        );
      }
      await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 200, req);
      return new NextResponse(streamed.data.body, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const completion = await withAgentCapacity(async () => {
      let lastError = '';
      for (const model of models) {
        if (!circuitAllows(`model:${model}`)) continue;
        const res = await litellm.chatRaw(
          model,
          messages.length ? messages : [{ role: 'user', content: userContent }],
          {
            temperature: typeof body.temperature === 'number' ? body.temperature : 0.3,
            max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : 1200,
          }
        );
        if (!res.success || !res.data) {
          lastError = res.error || 'failed';
          console.warn('[v1.ai] model failed', model, String(lastError).slice(0, 200));
          recordCircuitFailure(`model:${model}`);
          continue;
        }
        recordCircuitSuccess(`model:${model}`);
        return { model, data: res.data };
      }
      throw new Error(lastError || 'All models unavailable');
    });

    await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 200, req);
    const data = completion.data as Record<string, unknown>;
    return NextResponse.json({
      ...data,
      model: completion.model,
      id: data.id || `chatcmpl_${crypto.randomUUID()}`,
      object: data.object || 'chat.completion',
    });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : 'Completion failed';
    console.warn('[v1.ai] completion failed', raw.slice(0, 240));
    await logAgentApiUsage(auth.apiKeyId, '/api/v1/ai/chat/completions', 'POST', 502, req);
    return NextResponse.json(
      { error: { message: sanitizePublicInferenceError(raw), type: 'api_error' } },
      { status: 502 }
    );
  }
}

const handlers = withDeskEvents('desk.ai-gateway', { POST: deskPost });
export const POST = handlers.POST;
