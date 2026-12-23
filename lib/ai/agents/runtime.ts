import { CONTACT } from '@/lib/contact';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { PERSONA_SYSTEM } from '@/lib/ai/assistant/personas';
import type { AssistantChatMessage, AssistantToolCall } from '@/lib/ai/assistant/types';
import {
  circuitAllows,
  recordCircuitFailure,
  recordCircuitSuccess,
  withAgentCapacity,
} from './capacity';
import { formatKnowledgeForPrompt, searchKnowledgeBase } from './knowledge';
import { formatProductRoutesForPrompt, searchProductRoutes } from './product-routes';
import { hydrateAutonomyModeFromDb } from './autonomy';
import {
  appendAssistantMessages,
  ensureAssistantSession,
  loadMemoryFacts,
  maybePersistMemoryFacts,
} from './memory';
import {
  publicOfflineAssistantReply,
  resolveLiveModelPool,
  sanitizePublicInferenceError,
} from './model-pool';
import { routeAgentIntent } from './router';
import { specialistFor } from './specialists';
import { buildToolPlane, executeToolsParallel } from './tool-plane';
import { getAutonomyPolicy } from './autonomy';
import type { AgentRuntimeInput, AgentTurnResult } from './types';

const MAX_HISTORY = 24;

function maxToolRounds(persona: AgentRuntimeInput['persona']): number {
  const hint = getAutonomyPolicy().maxToolRoundsHint;
  if (persona === 'marketing') return Math.min(2, hint);
  if (persona === 'portal') return Math.min(3, hint);
  return Math.max(2, Math.min(6, Number(process.env.AGENT_MAX_TOOL_ROUNDS || hint) || hint));
}

function failFastTimeoutMs(attemptIndex: number): number {
  const primary = Number(process.env.AGENT_CHAT_TIMEOUT_MS || 28_000) || 28_000;
  const failfast = Number(process.env.AGENT_MODEL_FAILFAST_MS || 12_000) || 12_000;
  return attemptIndex === 0 ? primary : Math.min(primary, failfast);
}

function offlineReply(isAdmin: boolean): string {
  const tip = publicOfflineAssistantReply({ isAdmin });
  // Contact is public; never append LiteLLM JSON / circuits / model ids.
  return `${tip} Support: ${CONTACT.email.support} · ${CONTACT.phone.primary}`;
}

function groundedFallbackReply(
  hits: ReturnType<typeof searchKnowledgeBase>,
  routes: ReturnType<typeof searchProductRoutes>,
  isAdmin: boolean
): string {
  if (!hits.length && !routes.length) return offlineReply(isAdmin);
  const lines = [
    'The model is unavailable, so this answer is from live product routes and published guides:',
  ];
  for (const route of routes.slice(0, 3)) {
    lines.push(`- ${route.title}: ${route.href}`);
    route.steps.forEach((step, i) => lines.push(`  ${i + 1}. ${step}`));
  }
  for (const hit of hits.filter((h) => h.source !== 'route' && h.score >= 2).slice(0, 2)) {
    lines.push(`- ${hit.title}${hit.href ? ` (${hit.href})` : ''}`);
  }
  lines.push(`Support: ${CONTACT.email.support} · ${CONTACT.phone.primary}`);
  return lines.join('\n');
}

function extractAssistantMessage(data: Record<string, unknown>): {
  content: string;
  tool_calls: AssistantToolCall[];
} {
  const choices = data.choices as Array<{ message?: Record<string, unknown> }> | undefined;
  const message = choices?.[0]?.message || {};
  const content = typeof message.content === 'string' ? message.content : '';
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const tool_calls: AssistantToolCall[] = rawCalls
    .map((c: unknown) => {
      const call = c as {
        id?: string;
        type?: string;
        function?: { name?: string; arguments?: string };
      };
      if (!call?.function?.name) return null;
      return {
        id: String(call.id || `call_${Math.random().toString(36).slice(2, 10)}`),
        type: 'function' as const,
        function: {
          name: String(call.function.name),
          arguments: String(call.function.arguments || '{}'),
        },
      };
    })
    .filter(Boolean) as AssistantToolCall[];
  return { content, tool_calls };
}

/**
 * MCP-first multi-agent supervisor:
 * capacity → route → plan → ground → unified tool plane (assistant + MCP/AG) → parallel tools → memory.
 */
export async function runAgentTurn(input: AgentRuntimeInput): Promise<AgentTurnResult> {
  return withAgentCapacity(async () => {
    const { persona, ctx, onEvent } = input;
    const emit = async (e: Parameters<NonNullable<typeof onEvent>>[0]) => {
      if (onEvent) await onEvent(e);
    };

    await hydrateAutonomyModeFromDb();

    const routed = routeAgentIntent(input.userMessage, persona);
    const specialist = specialistFor(routed.agentId);
    await emit({ type: 'route', agentId: routed.agentId, reason: routed.reason });
    await emit({ type: 'plan', steps: routed.plan });

    const grounded = searchKnowledgeBase(input.userMessage, 5, persona);
    const groundedSources = grounded.map((g) => `${g.source}:${g.id}`);
    const groundingPack = formatKnowledgeForPrompt(grounded);
    const matchedRoutes = searchProductRoutes(input.userMessage, { persona, limit: 4 });
    const routePack = formatProductRoutesForPrompt(matchedRoutes);

    const memoryFacts = await loadMemoryFacts({
      supabaseAdmin: ctx.supabaseAdmin,
      userId: ctx.userId,
      persona,
    });

    const memoryBlock =
      memoryFacts.length > 0
        ? `Known user facts:\n${memoryFacts.map((f) => `- ${f.key}: ${f.value}`).join('\n')}`
        : '';

    const autonomy = getAutonomyPolicy();
    const enableMcp =
      (autonomy.allowsMcp || (persona === 'admin' && autonomy.allowsReadTools)) &&
      input.enableMcp !== false &&
      Boolean(ctx.userId);
    const toolPlane = buildToolPlane({
      persona,
      preferredTools: specialist.preferredTools,
      ctx,
      enableMcp,
      autonomy,
    });

    const system = [
      PERSONA_SYSTEM[persona],
      specialist.systemAddon,
      `Active agent: ${specialist.label} (${specialist.id}). Route reason: ${routed.reason}.`,
      `Autonomy mode: ${autonomy.mode} — ${autonomy.summary}`,
      `Plan:\n${routed.plan.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
      'Do the work: call tools, then give numbered steps and live paths such as /portal/signup. Never say a public route is missing just because a KB slug missed.',
      enableMcp
        ? 'MCP/Action-Gateway tools are available for cloud ops. If a tool returns pending_approval or require_confirmation, tell the user an admin must approve at /admin/approval-queue/ — do not claim it succeeded.'
        : autonomy.mode === 'observe'
          ? 'Observe mode: answer from grounding; avoid inventing ops state.'
          : 'MCP cloud tools are disabled for this turn; use knowledge, routes, contact, plan, and account tools. Switch AI Gateway autonomy to Propose for cloud reads.',
      groundingPack,
      routePack,
      memoryBlock,
    ]
      .filter(Boolean)
      .join('\n\n');

    const history = (input.history || [])
      .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'tool')
      .slice(-MAX_HISTORY);

    const messages: AssistantChatMessage[] = [
      { role: 'system', content: system },
      ...history.map((m) => ({
        role: m.role as AssistantChatMessage['role'],
        content: m.content,
      })),
      { role: 'user', content: String(input.userMessage || '').slice(0, 4000) },
    ];

    const litellm = new LiteLLMClient();
    const models = await resolveLiveModelPool(input.model);
    const toolsUsed: string[] = [];
    let providerLive = false;
    let usedModel: string | null = null;
    let lastError = '';
    let reply = '';
    const roundsCap = maxToolRounds(persona);

    if (models.length === 0) {
      reply = groundedFallbackReply(grounded, matchedRoutes, ctx.isAdmin || persona === 'admin');
    }

    for (let mi = 0; mi < models.length; mi++) {
      const model = models[mi];
      if (!circuitAllows(`model:${model}`)) continue;

      for (let round = 0; round < roundsCap; round++) {
        const res = await litellm.chatRaw(model, messages, {
          tools: toolPlane.definitions.length ? toolPlane.definitions : undefined,
          tool_choice: toolPlane.definitions.length ? 'auto' : 'none',
          temperature: 0.3,
          max_tokens: persona === 'marketing' ? 800 : 1200,
          timeoutMs: failFastTimeoutMs(mi),
        });

        if (!res.success || !res.data) {
          const errText = String(res.error || 'model failed');
          const toolsRejected =
            Boolean(toolPlane.definitions.length) &&
            /tool|function.?call|unsupported|schema|invalid.?request/i.test(errText);
          if (toolsRejected) {
            const retry = await litellm.chatRaw(model, messages, {
              temperature: 0.3,
              max_tokens: persona === 'marketing' ? 800 : 1200,
              timeoutMs: failFastTimeoutMs(mi),
            });
            if (retry.success && retry.data) {
              recordCircuitSuccess(`model:${model}`);
              providerLive = true;
              usedModel = model;
              const extractedRetry = extractAssistantMessage(retry.data);
              reply =
                (extractedRetry.content || '').trim() ||
                'I do not have a useful answer for that yet.';
              await emit({ type: 'token', text: reply });
              break;
            }
          }
          lastError = errText;
          console.warn('[agent.runtime] model failed', model, errText.slice(0, 200));
          recordCircuitFailure(`model:${model}`);
          break;
        }

        recordCircuitSuccess(`model:${model}`);
        providerLive = true;
        usedModel = model;
        const extracted = extractAssistantMessage(res.data);

        if (extracted.tool_calls.length === 0) {
          reply = (extracted.content || '').trim() || 'I do not have a useful answer for that yet.';
          await emit({ type: 'token', text: reply });
          break;
        }

        messages.push({
          role: 'assistant',
          content: extracted.content || null,
          tool_calls: extracted.tool_calls,
        });

        const executed = await executeToolsParallel(
          extracted.tool_calls,
          toolPlane.execute,
          async (phase, name, ok) => {
            if (phase === 'start') {
              toolsUsed.push(name);
              await emit({ type: 'tool_start', name });
            } else {
              await emit({ type: 'tool_end', name, ok: Boolean(ok) });
            }
          }
        );

        for (const { call, result } of executed) {
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            name: call.function.name,
            content: JSON.stringify(result).slice(0, 6000),
          });
        }
      }

      if (providerLive && reply) break;
      if (providerLive && !reply) {
        reply =
          'I ran tools across the agent mesh but could not finish a final answer. Try a more specific ask.';
        break;
      }
    }

    if (!providerLive && !reply) {
      // lastError stays server-side only — never echo LiteLLM payloads to the browser.
      void sanitizePublicInferenceError(lastError);
      reply = groundedFallbackReply(grounded, matchedRoutes, ctx.isAdmin || persona === 'admin');
    }

    const result: AgentTurnResult = {
      reply,
      messages: [...messages, { role: 'assistant', content: reply }],
      toolsUsed,
      model: usedModel,
      providerLive,
      persona,
      requestId: ctx.requestId,
      agentId: routed.agentId,
      sessionId: input.sessionId || null,
      plan: routed.plan,
      groundedSources,
    };

    // Emit answer first — persistence must not block the user-visible reply.
    await emit({ type: 'done', result });

    void (async () => {
      try {
        const sessionId = await ensureAssistantSession({
          supabaseAdmin: ctx.supabaseAdmin,
          sessionId: input.sessionId,
          userId: ctx.userId,
          persona,
          agentRoute: routed.agentId,
        });
        result.sessionId = sessionId;
        if (sessionId) {
          await appendAssistantMessages({
            supabaseAdmin: ctx.supabaseAdmin,
            sessionId,
            userMessage: input.userMessage,
            assistantReply: reply,
            agentId: routed.agentId,
            toolsUsed,
            model: usedModel,
          });
        }
        await maybePersistMemoryFacts({
          supabaseAdmin: ctx.supabaseAdmin,
          userId: ctx.userId,
          persona,
          sessionId,
          userMessage: input.userMessage,
        });
      } catch (e: unknown) {
        console.warn(
          '[agent.runtime] session persist failed',
          e instanceof Error ? e.message.slice(0, 160) : e
        );
      }
    })();

    return result;
  });
}
