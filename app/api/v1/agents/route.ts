export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { SPECIALISTS, runAgentTurn, getCapacitySnapshot, getAutonomyPolicy } from '@/lib/ai/agents';
import { getAgentControlPlane } from '@/lib/ai/agents/control-plane';
import { authenticateAgentApiKey, logAgentApiUsage } from '@/lib/ai/agents/api-auth';
import type { AssistantPersona } from '@/lib/ai/assistant/types';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


/**
 * GET /api/v1/agents — modular agent catalog (API-key).
 * POST /api/v1/agents — run multi-agent mesh { message, persona?, model?, sessionId? }.
 */
async function deskGet(req: NextRequest) {
  const auth = await authenticateAgentApiKey(req);
  if (!auth) return err('UNAUTHORIZED', 'Invalid API key', { status: 401 });
  await logAgentApiUsage(auth.apiKeyId, '/api/v1/agents', 'GET', 200, req);

  const plane = await getAgentControlPlane();
  return ok({
    apiFirst: true,
    mcpFirst: true,
    autonomyFirst: true,
    mcpTool: 'vaulthost_agent_run',
    mcpEndpoint: '/api/action-gateway/mcp',
    stream: '/api/assistant/chat/stream',
    sessionChat: '/api/assistant/chat',
    openaiCompat: '/api/v1/ai/chat/completions',
    specialists: SPECIALISTS.map((s) => ({
      id: s.id,
      label: s.label,
      personas: s.personas,
      preferredTools: s.preferredTools,
    })),
    capacity: getCapacitySnapshot(),
    autonomy: getAutonomyPolicy(),
    controlPlane: {
      generatedAt: plane.generatedAt,
      modelAttempts: plane.modelAttempts,
      inventory: plane.inventory,
      honesty: plane.honesty,
      surfaces: plane.surfaces,
    },
  });
}

async function deskPost(req: NextRequest) {
  const auth = await authenticateAgentApiKey(req);
  if (!auth) return err('UNAUTHORIZED', 'Invalid API key', { status: 401 });

  const body = await req.json().catch(() => ({}));
  const message = String(body.message || body.content || '').trim();
  if (!message) {
    await logAgentApiUsage(auth.apiKeyId, '/api/v1/agents', 'POST', 400, req);
    return err('BAD_REQUEST', 'message is required', { status: 400 });
  }

  const rawPersona = String(body.persona || 'portal').toLowerCase();
  const persona: AssistantPersona =
    rawPersona === 'admin' || rawPersona === 'marketing' || rawPersona === 'portal'
      ? rawPersona
      : 'portal';

  // API-key callers never get admin persona without staff session — downgrade.
  const safePersona: AssistantPersona = persona === 'admin' ? 'portal' : persona;

  let supabaseAdmin;
  try {
    supabaseAdmin = getServiceRoleClient();
  } catch {
    await logAgentApiUsage(auth.apiKeyId, '/api/v1/agents', 'POST', 503, req);
    return err('CONFIG', 'Assistant backend is not configured', { status: 503 });
  }

  const historyRaw = Array.isArray(body.history) ? body.history : [];
  const history = historyRaw.slice(-24).map((m: { role?: string; content?: string }) => ({
    role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
    content: String(m.content || '').slice(0, 4000),
  }));

  try {
    const result = await runAgentTurn({
      persona: safePersona,
      userMessage: message.slice(0, 4000),
      history,
      model: typeof body.model === 'string' ? body.model : undefined,
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : null,
      enableMcp: true,
      ctx: {
        persona: safePersona,
        userId: auth.userId,
        email: null,
        isAdmin: false,
        supabaseAdmin,
        supabaseUser: null,
        requestId: crypto.randomUUID(),
      },
    });

    await logAgentApiUsage(auth.apiKeyId, '/api/v1/agents', 'POST', 200, req);
    return ok({
      reply: result.reply,
      agentId: result.agentId,
      sessionId: result.sessionId,
      toolsUsed: result.toolsUsed,
      model: result.model,
      providerLive: result.providerLive,
      plan: result.plan,
      groundedSources: result.groundedSources,
      requestId: result.requestId,
      capacity: getCapacitySnapshot(),
    });
  } catch (e: unknown) {
    console.warn('[v1.agents]', e instanceof Error ? e.message : e);
    await logAgentApiUsage(auth.apiKeyId, '/api/v1/agents', 'POST', 500, req);
    return err('AGENT_ERROR', 'Agent mesh failed', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.agents', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
