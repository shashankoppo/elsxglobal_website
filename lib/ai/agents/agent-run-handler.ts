import type { ActionIntent } from '@/lib/action-gateway/types';
import { DomainError } from '@/lib/modules/errors';
import { setAgentRunHandler } from '@/lib/modules/intelligence/agentRunSlot';
import { runAgentTurn } from '@/lib/ai/agents/runtime';

export async function executeAgentRunIntent(intent: ActionIntent): Promise<unknown> {
  const params = (intent.parameters || {}) as Record<string, unknown>;
  const message = String(params.message || '').trim();
  if (!message) {
    throw new DomainError('validation', 'message is required for agent_run', 400);
  }

  const rawPersona = String(params.persona || 'portal').toLowerCase();
  const persona =
    rawPersona === 'admin' || rawPersona === 'marketing' || rawPersona === 'portal'
      ? rawPersona
      : 'portal';

  const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
  const crypto = await import('crypto');

  let supabaseAdmin;
  try {
    supabaseAdmin = getServiceRoleClient();
  } catch {
    throw new DomainError('validation', 'Assistant backend is not configured', 503);
  }

  const turn = await runAgentTurn({
    persona,
    userMessage: message.slice(0, 4000),
    history: [],
    model: typeof params.model === 'string' ? params.model : undefined,
    sessionId: typeof params.sessionId === 'string' ? params.sessionId : null,
    enableMcp: false,
    ctx: {
      persona,
      userId: intent.actor.tenantId || intent.actor.id || null,
      email: null,
      isAdmin: persona === 'admin',
      supabaseAdmin,
      supabaseUser: null,
      requestId: crypto.randomUUID(),
    },
  });

  return {
    success: true,
    action: 'ai_gateway.agent_run',
    resourceUri: intent.resourceUri,
    agentId: turn.agentId,
    reply: turn.reply,
    toolsUsed: turn.toolsUsed,
    model: turn.model,
    providerLive: turn.providerLive,
    sessionId: turn.sessionId,
    plan: turn.plan,
    groundedSources: turn.groundedSources,
    requestId: turn.requestId,
  };
}

setAgentRunHandler(executeAgentRunIntent);
