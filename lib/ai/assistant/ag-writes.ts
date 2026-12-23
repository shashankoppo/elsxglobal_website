import crypto from 'crypto';
import type { ActionIntent } from '@/lib/action-gateway/types';

function safeEmail(email?: string | null): string | undefined {
  const v = String(email || '').trim();
  return v.includes('@') ? v : undefined;
}

export async function runAssistantGatewayWrite(input: {
  userId: string | null;
  email?: string | null;
  actionVerb: 'create_ticket' | 'create_lead' | 'upsert_memory';
  resourceUri: string;
  parameters: Record<string, unknown>;
}): Promise<{ ok: true; output: unknown } | { ok: false; error: string }> {
  const actorId = input.userId || 'anonymous-assistant';
  const intent: ActionIntent = {
    intentId: crypto.randomUUID(),
    actor: {
      id: actorId,
      type: 'user',
      tenantId: input.userId || 'public',
      email: safeEmail(input.email),
      roles: input.userId ? ['customer'] : ['lead_capture'],
    },
    targetService: 'platform',
    actionVerb: input.actionVerb,
    resourceUri: input.resourceUri,
    parameters: input.parameters,
    idempotencyKey: `asst_${input.actionVerb}_${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
  };

  try {
    const { processActionIntent } = await import('@/lib/action-gateway/gateway');
    const result = await processActionIntent(intent);
    if (result.status !== 'executed') {
      return { ok: false, error: result.message || 'Action Gateway did not execute the write.' };
    }
    return { ok: true, output: result.executionOutput };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Write failed';
    return { ok: false, error: message };
  }
}
