import { CONTACT } from '@/lib/contact';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { PERSONA_SYSTEM } from './personas';
import { executeAssistantTool, toolDefinitionsForPersona } from './tools/registry';
import type {
  AssistantChatMessage,
  AssistantPersona,
  AssistantToolCall,
  AssistantToolContext,
  AssistantTurnResult,
} from './types';

const MAX_TOOL_ROUNDS = 4;
const MAX_HISTORY = 16;

const DEFAULT_MODELS = ['gpt-4o-mini', 'gemini-2.0-flash', 'claude-3-haiku', 'llama-3-70b'];

function offlineReply(persona: AssistantPersona): string {
  return (
    `I cannot reach the LiteLLM inference proxy right now, so I am offline for generative answers. ` +
    `For ${persona} help, contact ${CONTACT.email.support} or ${CONTACT.phone.primary}. ` +
    `Admins: fix the master key under Settings → Provisioning, then Probe LiteLLM.`
  );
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

export async function runAssistantTurn(input: {
  persona: AssistantPersona;
  history: AssistantChatMessage[];
  userMessage: string;
  ctx: AssistantToolContext;
  model?: string;
}): Promise<AssistantTurnResult> {
  const { persona, ctx } = input;
  const toolsUsed: string[] = [];
  const requestId = ctx.requestId;

  const history = (input.history || [])
    .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'tool')
    .slice(-MAX_HISTORY);

  const messages: AssistantChatMessage[] = [
    { role: 'system', content: PERSONA_SYSTEM[persona] },
    ...history,
    { role: 'user', content: String(input.userMessage || '').slice(0, 4000) },
  ];

  const tools = toolDefinitionsForPersona(persona);
  const litellm = new LiteLLMClient();
  const models = input.model
    ? [input.model, ...DEFAULT_MODELS.filter((m) => m !== input.model)]
    : DEFAULT_MODELS;

  let providerLive = false;
  let usedModel: string | null = null;
  let lastError = '';

  for (const model of models) {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const res = await litellm.chatRaw(model, messages, {
        tools: tools.length ? tools : undefined,
        tool_choice: tools.length ? 'auto' : 'none',
        temperature: 0.35,
        max_tokens: 1200,
      });

      if (!res.success || !res.data) {
        lastError = res.error || 'model failed';
        break; // try next model
      }

      providerLive = true;
      usedModel = model;
      const { content, tool_calls } = extractAssistantMessage(res.data);

      if (tool_calls.length === 0) {
        const reply = (content || '').trim() || 'I do not have a useful answer for that yet.';
        return {
          reply,
          messages: [...messages, { role: 'assistant', content: reply }],
          toolsUsed,
          model: usedModel,
          providerLive,
          persona,
          requestId,
        };
      }

      messages.push({
        role: 'assistant',
        content: content || null,
        tool_calls,
      });

      for (const call of tool_calls) {
        toolsUsed.push(call.function.name);
        const result = await executeAssistantTool(call.function.name, call.function.arguments, ctx);
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: call.function.name,
          content: JSON.stringify(result).slice(0, 6000),
        });
      }
      // continue loop for model to consume tool results
    }

    if (providerLive) {
      // Exhausted tool rounds without a final text answer
      return {
        reply:
          'I ran tools but could not finish a final answer. Try asking more specifically, or contact support.',
        messages,
        toolsUsed,
        model: usedModel,
        providerLive,
        persona,
        requestId,
      };
    }
  }

  return {
    reply: offlineReply(persona) + (lastError ? ` (${lastError.slice(0, 120)})` : ''),
    messages,
    toolsUsed,
    model: null,
    providerLive: false,
    persona,
    requestId,
  };
}
