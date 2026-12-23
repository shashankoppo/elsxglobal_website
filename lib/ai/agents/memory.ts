import type { AssistantPersona } from '@/lib/ai/assistant/types';
import { auditAssistantDirectWrite } from '@/lib/ai/assistant/audit-write';

type AnySb = {
  from: (t: string) => any; /* PostgREST — TODO: generated types */
};

export type SessionRow = {
  id: string;
  user_id: string | null;
  persona: AssistantPersona;
  agent_route: string | null;
};

export async function ensureAssistantSession(input: {
  supabaseAdmin: unknown;
  sessionId?: string | null;
  userId: string | null;
  persona: AssistantPersona;
  agentRoute?: string;
}): Promise<string | null> {
  const sb = input.supabaseAdmin as AnySb;
  if (!sb?.from) return null;

  if (input.sessionId) {
    const { data } = await sb
      .from('assistant_sessions')
      .select('id')
      .eq('id', input.sessionId)
      .maybeSingle();
    if (data?.id) {
      await sb
        .from('assistant_sessions')
        .update({
          last_message_at: new Date().toISOString(),
          agent_route: input.agentRoute || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', data.id);
      return data.id as string;
    }
  }

  const { data, error } = await sb
    .from('assistant_sessions')
    .insert({
      user_id: input.userId,
      persona: input.persona,
      agent_route: input.agentRoute || null,
      title: 'Agent session',
      last_message_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (error || !data?.id) {
    console.warn('[assistant.memory] session create failed', error?.message);
    return null;
  }
  return data.id as string;
}

export async function appendAssistantMessages(input: {
  supabaseAdmin: unknown;
  sessionId: string;
  userMessage: string;
  assistantReply: string;
  agentId: string;
  toolsUsed: string[];
  model: string | null;
}): Promise<void> {
  const sb = input.supabaseAdmin as AnySb;
  if (!sb?.from) return;
  const rows = [
    {
      session_id: input.sessionId,
      role: 'user',
      content: input.userMessage.slice(0, 8000),
      agent_id: null,
      tools_used: [],
      model: null,
    },
    {
      session_id: input.sessionId,
      role: 'assistant',
      content: input.assistantReply.slice(0, 12000),
      agent_id: input.agentId,
      tools_used: input.toolsUsed,
      model: input.model,
      metadata: { toolsUsed: input.toolsUsed },
    },
  ];
  const { error } = await sb.from('assistant_messages').insert(rows);
  if (error) console.warn('[assistant.memory] message insert failed', error.message);
}

export async function loadMemoryFacts(input: {
  supabaseAdmin: unknown;
  userId: string | null;
  persona: AssistantPersona;
  limit?: number;
}): Promise<Array<{ key: string; value: string }>> {
  if (!input.userId) return [];
  const sb = input.supabaseAdmin as AnySb;
  const { data, error } = await sb
    .from('assistant_memory_facts')
    .select('fact_key,fact_value')
    .eq('user_id', input.userId)
    .eq('persona', input.persona)
    .order('updated_at', { ascending: false })
    .limit(input.limit || 12);
  if (error || !data) return [];
  return (data as Array<{ fact_key: string; fact_value: string }>).map((r) => ({
    key: r.fact_key,
    value: r.fact_value,
  }));
}

/** Lightweight preference capture — name/email style facts from the user message. */
export async function maybePersistMemoryFacts(input: {
  supabaseAdmin: unknown;
  userId: string | null;
  persona: AssistantPersona;
  sessionId: string | null;
  userMessage: string;
}): Promise<void> {
  if (!input.userId) return;
  const sb = input.supabaseAdmin as AnySb;
  const msg = input.userMessage;
  const email = msg.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const facts: Array<{ key: string; value: string }> = [];
  if (email) facts.push({ key: 'preferred_email', value: email.toLowerCase() });
  const name = msg.match(/\b(?:my name is|i am|i'm)\s+([A-Za-z][A-Za-z .'-]{1,60})/i)?.[1];
  if (name) facts.push({ key: 'preferred_name', value: name.trim().slice(0, 80) });
  if (!facts.length) return;

  for (const f of facts) {
    const { error } = await sb.from('assistant_memory_facts').upsert(
      {
        user_id: input.userId,
        persona: input.persona,
        session_id: input.sessionId,
        fact_key: f.key,
        fact_value: f.value,
        source: 'inferred',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,persona,fact_key' }
    );
    if (error) console.warn('[assistant.memory] fact upsert failed', error.message);
  }
  await auditAssistantDirectWrite({
    userId: input.userId,
    actionVerb: 'memory.upsert_fact',
    resourceUri: `memory://facts/${input.userId}`,
    after: { keys: facts.map((f) => f.key) },
  });
}
