import type { ActionIntent } from '@/lib/action-gateway/types';
import { DomainError } from '@/lib/modules/errors';

type IntentHandler = (intent: ActionIntent) => Promise<unknown>;

type AnySb = {
  from: (t: string) => any; /* PostgREST builder — TODO: generated DB types */
};

async function adminClient(): Promise<AnySb> {
  const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
  return getServiceRoleClient() as unknown as AnySb;
}

function paramsOf(intent: ActionIntent): Record<string, unknown> {
  return (intent.parameters || {}) as Record<string, unknown>;
}

export const createTicketHandler: IntentHandler = async (intent) => {
  const userId = intent.actor.tenantId || intent.actor.id;
  if (!userId || userId === 'public' || userId === 'anonymous-assistant') {
    throw new DomainError('scope_denied', 'Sign in required to open a ticket', 401);
  }
  const p = paramsOf(intent);
  const title = String(p.title || '').trim();
  const message = String(p.message || '').trim();
  const priority = String(p.priority || 'medium').trim() || 'medium';
  if (title.length < 3 || message.length < 8) {
    throw new DomainError('validation', 'Title (≥3) and message (≥8 chars) required.', 400);
  }

  const sb = await adminClient();
  let { data, error } = await sb
    .from('support_tickets')
    .insert({
      user_id: userId,
      user_email: intent.actor.email || null,
      title,
      message,
      priority,
      status: 'open',
    })
    .select('id,title,subject,status,created_at')
    .single();

  if (error) {
    const retry = await sb
      .from('support_tickets')
      .insert({
        user_id: userId,
        user_email: intent.actor.email || null,
        subject: title,
        description: message,
        priority,
        status: 'open',
      })
      .select('id,subject,status,created_at')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new DomainError('validation', 'Ticket create failed.', 500);
  }
  return { ticket: data, href: '/portal/support' };
};

export const createLeadHandler: IntentHandler = async (intent) => {
  const p = paramsOf(intent);
  const full_name = String(p.full_name || '').trim().slice(0, 120);
  const work_email = String(p.work_email || '').trim().toLowerCase().slice(0, 180);
  const message = String(p.message || '').trim().slice(0, 2000);
  if (full_name.length < 2 || !work_email.includes('@')) {
    throw new DomainError('validation', 'Valid full_name and work_email are required.', 400);
  }

  const sb = await adminClient();
  const { error } = await sb.from('leads').insert({
    full_name,
    work_email,
    intent: 'assistant',
    source: 'assistant_marketing',
    message: message || null,
  });
  if (error) {
    throw new DomainError('validation', 'Could not save lead.', 500);
  }
  return { saved: true, work_email };
};

export const upsertMemoryHandler: IntentHandler = async (intent) => {
  const userId = intent.actor.tenantId || intent.actor.id;
  if (!userId || userId === 'public') {
    throw new DomainError('scope_denied', 'Sign in required to persist memory', 401);
  }
  const p = paramsOf(intent);
  const facts = Array.isArray(p.facts) ? p.facts : [];
  const persona = String(p.persona || 'portal');
  const sessionId = typeof p.sessionId === 'string' ? p.sessionId : null;
  const sb = await adminClient();
  const keys: string[] = [];

  for (const raw of facts) {
    const fact = raw as { key?: string; value?: string };
    const key = String(fact.key || '').trim();
    const value = String(fact.value || '').trim();
    if (!key || !value) continue;
    const { error } = await sb.from('assistant_memory_facts').upsert(
      {
        user_id: userId,
        persona,
        session_id: sessionId,
        fact_key: key,
        fact_value: value,
        source: 'inferred',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,persona,fact_key' }
    );
    if (error) {
      throw new DomainError('validation', 'Memory fact upsert failed.', 500);
    }
    keys.push(key);
  }
  return { keys };
};

export function registerAssistantWriteHandlers(
  register: (service: string, verb: string, handler: IntentHandler) => void
): void {
  register('platform', 'create_ticket', createTicketHandler);
  register('platform', 'create_lead', createLeadHandler);
  register('platform', 'upsert_memory', upsertMemoryHandler);
}
