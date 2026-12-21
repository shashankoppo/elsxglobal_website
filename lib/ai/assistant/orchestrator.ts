import { runAgentTurn } from '@/lib/ai/agents/runtime';
import type {
  AssistantChatMessage,
  AssistantPersona,
  AssistantToolContext,
  AssistantTurnResult,
} from './types';

/**
 * Compatibility wrapper — all turns now run through the multi-agent runtime
 * (route → plan → ground → tools → memory).
 */
export async function runAssistantTurn(input: {
  persona: AssistantPersona;
  history: AssistantChatMessage[];
  userMessage: string;
  ctx: AssistantToolContext;
  model?: string;
  sessionId?: string | null;
}): Promise<AssistantTurnResult & {
  agentId: string;
  sessionId: string | null;
  plan: string[];
  groundedSources: string[];
}> {
  return runAgentTurn({
    persona: input.persona,
    history: input.history,
    userMessage: input.userMessage,
    ctx: input.ctx,
    model: input.model,
    sessionId: input.sessionId,
  });
}
