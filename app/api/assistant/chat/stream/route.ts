export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { resolvePersona, type AssistantChatMessage, type AssistantPersona } from '@/lib/ai/assistant';
import { runAgentTurn } from '@/lib/ai/agents';

/**
 * POST /api/assistant/chat/stream
 * SSE progress: route → plan → tool_start/end → done (hyperscaler-style agent telemetry).
 */
export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const body = await request.json().catch(() => ({}));
  const userMessage = String(body.message || body.content || '').trim();

  if (userMessage.length < 1) {
    return new Response(JSON.stringify({ error: 'message is required' }), { status: 400 });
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
    return new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401 });
  }
  if (persona === 'admin' && !isAdmin) {
    return new Response(JSON.stringify({ error: 'Admin privilege required' }), { status: 403 });
  }

  let supabaseAdmin;
  try {
    supabaseAdmin = getServiceRoleClient();
  } catch {
    return new Response(JSON.stringify({ error: 'Assistant backend not configured' }), { status: 503 });
  }

  const historyRaw = Array.isArray(body.history) ? body.history : [];
  const history: AssistantChatMessage[] = historyRaw
    .slice(-24)
    .map((m: { role?: string; content?: string }) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: String(m.content || '').slice(0, 4000),
    }))
    .filter((m: AssistantChatMessage) => Boolean(m.content));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        send('meta', { requestId, persona });
        await runAgentTurn({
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
          onEvent: async (ev) => {
            if (ev.type === 'route') send('route', { agentId: ev.agentId, reason: ev.reason });
            else if (ev.type === 'plan') send('plan', { steps: ev.steps });
            else if (ev.type === 'tool_start') send('tool_start', { name: ev.name });
            else if (ev.type === 'tool_end') send('tool_end', { name: ev.name, ok: ev.ok });
            else if (ev.type === 'token') send('token', { text: ev.text });
            else if (ev.type === 'done') {
              send('done', {
                reply: ev.result.reply,
                agentId: ev.result.agentId,
                sessionId: ev.result.sessionId,
                toolsUsed: ev.result.toolsUsed,
                model: ev.result.model,
                providerLive: ev.result.providerLive,
                plan: ev.result.plan,
                groundedSources: ev.result.groundedSources,
                requestId: ev.result.requestId,
              });
            } else if (ev.type === 'error') send('error', { message: ev.message });
          },
        });
      } catch (e: unknown) {
        send('error', { message: e instanceof Error ? e.message : 'Agent failed' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Request-Id': requestId,
    },
  });
}
