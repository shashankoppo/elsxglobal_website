import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { publishBusEvent } from '@/lib/bus/eventBus';
import type { DeskEventInput } from '@/lib/bus/schema';

export async function emitDeskEvent(input: DeskEventInput): Promise<void> {
  try {
    const admin = getServiceRoleClient();
    await publishBusEvent(admin, {
      channel: String(input.channel),
      eventType: input.eventType,
      modelId: input.modelId || String(input.channel),
      recordId: input.recordId || null,
      actorUserId: input.userId || null,
      audience: input.audience || (input.userId ? 'user' : 'staff'),
      payload: {
        ...(input.payload || {}),
        userId: input.userId || null,
      },
    });
  } catch {
    /* bus must not fail the desk mutation */
  }
}

export async function emitDeskMutation(input: {
  channel: string;
  method: string;
  action?: string;
  recordId?: string | null;
  payload?: Record<string, unknown>;
}): Promise<void> {
  let userId: string | null = null;
  try {
    const supabase = createUserScopedClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id || null;
  } catch {
    userId = null;
  }
  const action = String(input.action || input.method || 'write').toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  await emitDeskEvent({
    channel: input.channel,
    eventType: `${input.channel}.${action}`,
    userId,
    recordId: input.recordId || null,
    payload: {
      method: input.method,
      action,
      ...(input.payload || {}),
    },
  });
}

export async function emitRuntimeEvent(input: {
  channel: string;
  eventType: string;
  userId?: string | null;
  recordId?: string | null;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await emitDeskEvent({
    channel: input.channel,
    eventType: input.eventType,
    userId: input.userId || null,
    recordId: input.recordId || null,
    audience: input.userId ? 'user' : 'staff',
    payload: input.payload,
  });
}
