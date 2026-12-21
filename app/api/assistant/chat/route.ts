export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import {
  resolvePersona,
  runAssistantTurn,
  type AssistantChatMessage,
  type AssistantPersona,
} from '@/lib/ai/assistant';

/**
 * POST /api/assistant/chat
 * Multi-agent plane — route → plan → KB ground → tools → session memory.
 */
export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  try {
    const body = await request.json().catch(() => ({}));
    const userMessage = String(body.message || body.content || '').trim();
    if (userMessage.length < 1) {
      return err('BAD_REQUEST', 'message is required', { status: 400 });
    }
    if (userMessage.length > 4000) {
      return err('BAD_REQUEST', 'message too long', { status: 400 });
    }

    const supabase = createUserScopedClient();
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const isAdmin = user ? isStaffAdminFromAppMetadata(user) : false;
    const persona: AssistantPersona = resolvePersona(body.persona, {
      isAdmin,
      authenticated: Boolean(user),
    });

    if (persona === 'portal' && !user) {
      return err('UNAUTHORIZED', 'Sign in required for the portal assistant', { status: 401 });
    }
    if (persona === 'admin' && !isAdmin) {
      return err('FORBIDDEN', 'Admin privilege required', { status: 403 });
    }

    const historyRaw = Array.isArray(body.history) ? body.history : [];
    const history: AssistantChatMessage[] = historyRaw
      .slice(-24)
      .map((m: { role?: string; content?: string }) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: String(m.content || '').slice(0, 4000),
      }))
      .filter((m: AssistantChatMessage) => Boolean(m.content));

    let supabaseAdmin;
    try {
      supabaseAdmin = getServiceRoleClient();
    } catch {
      return err('CONFIG', 'Assistant backend is not configured', { status: 503 });
    }

    const result = await runAssistantTurn({
      persona,
      history,
      userMessage,
      model: typeof body.model === 'string' ? body.model : undefined,
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : null,
      ctx: {
        persona,
        userId: user?.id || null,
        email: user?.email || null,
        isAdmin,
        supabaseAdmin,
        supabaseUser: user ? supabase : null,
        requestId,
      },
    });

    return ok({
      reply: result.reply,
      persona: result.persona,
      model: result.model,
      providerLive: result.providerLive,
      toolsUsed: result.toolsUsed,
      requestId: result.requestId,
      agentId: result.agentId,
      sessionId: result.sessionId,
      plan: result.plan,
      groundedSources: result.groundedSources,
    });
  } catch (e: unknown) {
    console.warn('[assistant.chat]', e instanceof Error ? e.message : e);
    return err('ASSISTANT_ERROR', 'Assistant failed to respond', { status: 500 });
  }
}

export async function GET() {
  return ok({
    service: 'assistant-agents',
    apiFirst: true,
    mcpFirst: true,
    personas: ['marketing', 'portal', 'admin'],
    agents: ['knowledge', 'billing', 'support', 'ops', 'sales', 'general'],
    endpoints: {
      chat: 'POST /api/assistant/chat',
      stream: 'POST /api/assistant/chat/stream',
      agentsApi: 'GET|POST /api/v1/agents',
      openaiCompat: 'POST /api/v1/ai/chat/completions',
      mcp: 'POST /api/action-gateway/mcp (tools/call vaulthost_agent_run)',
    },
    note: 'MCP-first multi-agent mesh: route → plan → KB → parallel assistant+MCP tools → memory. Capacity is process-local with circuit breakers — not a fake global PoP claim.',
  });
}
