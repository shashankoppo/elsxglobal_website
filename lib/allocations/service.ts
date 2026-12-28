/**
 * Resource allocations — how much / how / when / why.
 * Existing quota checks stay; this records every grant and remaining balance.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export const ALLOCATION_RESOURCES = [
  'seats',
  'api_calls',
  'storage',
  'bandwidth',
  'credits',
  'wallet',
  'iam',
  'cloud',
] as const;

export const ALLOCATION_MODES = ['one_time', 'recurring', 'payg'] as const;

export type AllocationResource = (typeof ALLOCATION_RESOURCES)[number];
export type AllocationMode = (typeof ALLOCATION_MODES)[number];

export type AllocationInput = {
  recipientUserId: string;
  recipientKind?: 'customer' | 'staff';
  resourceKind: AllocationResource;
  grantMode: AllocationMode;
  quantity: number;
  unit?: string;
  cycle?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  reason: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
};

type AllocClient = Pick<SupabaseClient, 'from'>;

export function isAllocationResource(value: string): value is AllocationResource {
  return (ALLOCATION_RESOURCES as readonly string[]).includes(value);
}

export function isAllocationMode(value: string): value is AllocationMode {
  return (ALLOCATION_MODES as readonly string[]).includes(value);
}

export function allocationStatus(row: {
  status?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
  remaining?: number | null;
}): string {
  if (row.status === 'revoked') return 'revoked';
  const now = Date.now();
  if (row.starts_at && new Date(row.starts_at).getTime() > now) return 'scheduled';
  if (row.expires_at && new Date(row.expires_at).getTime() < now) return 'expired';
  if (Number(row.remaining || 0) <= 0 && row.status !== 'revoked') return 'exhausted';
  return row.status || 'active';
}

async function writeEvent(
  admin: AllocClient,
  allocationId: string,
  eventType: string,
  input: { actorUserId?: string | null; actorEmail?: string | null; reason?: string | null; remaining?: number | null; payload?: Record<string, unknown> }
) {
  await admin.from('resource_allocation_events').insert({
    allocation_id: allocationId,
    event_type: eventType,
    actor_user_id: input.actorUserId || null,
    actor_email: input.actorEmail || null,
    reason: input.reason || null,
    remaining_after: input.remaining ?? null,
    payload: input.payload || {},
  });
}

export async function createAllocation(admin: AllocClient, input: AllocationInput) {
  const reason = String(input.reason || '').trim();
  if (reason.length < 3) throw new Error('A reason is required for every allocation');
  if (!input.recipientUserId) throw new Error('recipientUserId is required');
  if (!isAllocationResource(input.resourceKind)) throw new Error('Unknown resource kind');
  if (!isAllocationMode(input.grantMode)) throw new Error('Unknown grant mode');
  const quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || quantity < 0) throw new Error('Quantity must be zero or greater');

  const startsAt = input.startsAt || new Date().toISOString();
  const status = new Date(startsAt).getTime() > Date.now() ? 'scheduled' : 'active';
  const { data, error } = await admin
    .from('resource_allocations')
    .insert({
      recipient_user_id: input.recipientUserId,
      recipient_kind: input.recipientKind || 'customer',
      resource_kind: input.resourceKind,
      grant_mode: input.grantMode,
      quantity,
      remaining: quantity,
      unit: input.unit || (input.resourceKind === 'credits' || input.resourceKind === 'wallet' ? 'paise' : 'count'),
      cycle: input.cycle || null,
      starts_at: startsAt,
      expires_at: input.expiresAt || null,
      reason,
      status,
      granted_by: input.actorUserId || null,
      granted_by_email: input.actorEmail || null,
    })
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Allocation could not be saved');
  await writeEvent(admin, String(data.id), 'granted', {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    reason,
    remaining: quantity,
    payload: { resourceKind: input.resourceKind, grantMode: input.grantMode },
  });
  if (status === 'active') {
    await applyAllocationEndResource(admin, data as Record<string, unknown>, 'grant');
    await writeEvent(admin, String(data.id), 'applied', {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      reason,
      remaining: quantity,
    });
  }
  return data;
}

export async function revokeAllocation(
  admin: AllocClient,
  allocationId: string,
  input: { actorUserId?: string | null; actorEmail?: string | null; reason: string }
) {
  const reason = String(input.reason || '').trim();
  if (reason.length < 3) throw new Error('A revoke reason is required');
  const { data: existing } = await admin.from('resource_allocations').select('*').eq('id', allocationId).maybeSingle();
  if (!existing) throw new Error('Allocation not found');
  const remainingBefore = Number((existing as { remaining?: number }).remaining || 0);
  const { data, error } = await admin
    .from('resource_allocations')
    .update({
      status: 'revoked',
      remaining: 0,
      revoked_by: input.actorUserId || null,
      revoked_at: new Date().toISOString(),
      revoke_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq('id', allocationId)
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Allocation could not be revoked');
  await writeEvent(admin, allocationId, 'revoked', {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    reason,
    remaining: 0,
  });
  if (await allocationWasApplied(admin, allocationId)) {
    await applyAllocationEndResource(admin, { ...(existing as Record<string, unknown>), remaining: remainingBefore }, 'revoke');
  }
  return data;
}

export async function overrideAllocation(
  admin: AllocClient,
  allocationId: string,
  input: { remaining?: number; expiresAt?: string | null; reason: string; actorUserId?: string | null; actorEmail?: string | null }
) {
  const reason = String(input.reason || '').trim();
  if (reason.length < 3) throw new Error('An override reason is required');
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    reason,
  };
  if (input.remaining != null) patch.remaining = Number(input.remaining);
  if (input.expiresAt !== undefined) patch.expires_at = input.expiresAt;
  const { data: existing } = await admin.from('resource_allocations').select('*').eq('id', allocationId).maybeSingle();
  if (!existing) throw new Error('Allocation not found');
  const previousRemaining = Number((existing as { remaining?: number }).remaining || 0);
  const { data, error } = await admin
    .from('resource_allocations')
    .update(patch)
    .eq('id', allocationId)
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Allocation could not be overridden');
  await writeEvent(admin, allocationId, 'overridden', {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    reason,
    remaining: Number((data as { remaining?: number }).remaining || 0),
    payload: patch,
  });
  if (await allocationWasApplied(admin, allocationId)) {
    await applyAllocationEndResource(
      admin,
      { ...(data as Record<string, unknown>), previous_remaining: previousRemaining },
      'override'
    );
  }
  return data;
}

async function applyLiveCredits(
  admin: AllocClient,
  userId: string,
  deltaPaise: number,
  description: string,
  referenceId: string
) {
  if (!userId || !deltaPaise) return;
  const { data: current } = await admin
    .from('credit_balances')
    .select('balance_paise, lifetime_credited_paise')
    .eq('user_id', userId)
    .maybeSingle();
  const previous = current ? Number(current.balance_paise) || 0 : 0;
  const lifetime = current ? Number(current.lifetime_credited_paise) || 0 : 0;
  const next = previous + deltaPaise;
  await admin.from('credit_ledger').insert({
    user_id: userId,
    amount_paise: deltaPaise,
    balance_after_paise: next,
    type: deltaPaise > 0 ? 'promo' : 'adjustment',
    description,
    reference_id: referenceId,
  });
  await admin.from('credit_balances').upsert(
    {
      user_id: userId,
      balance_paise: next,
      lifetime_credited_paise: deltaPaise > 0 ? lifetime + deltaPaise : lifetime,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
}

export async function applyAllocationEndResource(
  admin: AllocClient,
  row: Record<string, unknown>,
  mode: 'grant' | 'revoke' | 'override' | 'consume'
) {
  const kind = String(row.resource_kind || '');
  const userId = String(row.recipient_user_id || '');
  const remaining = Number(row.remaining || 0);
  const quantity = Number(row.quantity || 0);
  const unit = String(row.unit || '');
  const allocationId = String(row.id || '');

  if ((kind === 'credits' || kind === 'wallet') && userId) {
    const asPaise = unit === 'paise' || !unit;
    if (mode === 'grant') {
      const paise = asPaise ? Math.round(quantity) : Math.round(quantity);
      await applyLiveCredits(admin, userId, Math.abs(paise), `Allocation ${allocationId} grant`, allocationId);
    } else if (mode === 'revoke') {
      const paise = asPaise ? Math.round(remaining) : Math.round(remaining);
      await applyLiveCredits(admin, userId, -Math.abs(paise), `Allocation ${allocationId} revoke`, allocationId);
    } else if (mode === 'override') {
      const previous = Number(row.previous_remaining ?? remaining);
      const delta = Math.round(remaining) - Math.round(previous);
      if (delta) {
        await applyLiveCredits(admin, userId, delta, `Allocation ${allocationId} override`, allocationId);
      }
    }
  }

  if ((kind === 'seats' || kind === 'api_calls') && userId) {
    const field = kind === 'seats' ? 'seat_limit' : 'api_rpm';
    const value = mode === 'revoke' ? null : Math.max(0, Math.round(remaining || quantity));
    try {
      await admin.from('access_rate_policies').upsert(
        {
          scope: 'user',
          scope_key: userId,
          [field]: value,
          notes: `Allocation ${allocationId} ${mode}`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'scope,scope_key' }
      );
    } catch {
      /* access rates exist after migration */
    }
  }
}

export async function consumeAllocation(
  admin: AllocClient,
  opts: { userId: string; resourceKind: AllocationResource; amount?: number }
) {
  const amount = Math.max(1, Number(opts.amount || 1));
  const { data } = await admin
    .from('resource_allocations')
    .select('*')
    .eq('recipient_user_id', opts.userId)
    .eq('resource_kind', opts.resourceKind)
    .in('status', ['active', 'scheduled'])
    .order('created_at', { ascending: true })
    .limit(20);
  const live = (data || []).filter((row: Record<string, unknown>) => allocationStatus(row as never) === 'active');
  if (!live.length) return { consumed: false, remaining: null as number | null };
  const row = live[0] as Record<string, unknown>;
  const next = Math.max(0, Number(row.remaining || 0) - amount);
  const status = next <= 0 ? 'exhausted' : 'active';
  await admin
    .from('resource_allocations')
    .update({ remaining: next, status, updated_at: new Date().toISOString() })
    .eq('id', row.id);
  await writeEvent(admin, String(row.id), 'consumed', { remaining: next, payload: { amount } });
  if (next <= 0) {
    const { publishBusEvent } = await import('@/lib/bus/eventBus');
    await publishBusEvent(admin, {
      channel: 'resource.allocation',
      eventType: 'quota.exhausted',
      modelId: 'resource.allocation',
      recordId: String(row.id),
      payload: { userId: opts.userId, allocationId: row.id, resourceKind: opts.resourceKind },
    });
  }
  return { consumed: true, remaining: next };
}

async function allocationWasApplied(admin: AllocClient, allocationId: string): Promise<boolean> {
  const { data } = await admin
    .from('resource_allocation_events')
    .select('id')
    .eq('allocation_id', allocationId)
    .eq('event_type', 'applied')
    .limit(1);
  return Boolean(data && data.length);
}

export async function activateDueAllocations(admin: AllocClient): Promise<number> {
  const now = new Date().toISOString();
  const { data } = await admin
    .from('resource_allocations')
    .select('*')
    .eq('status', 'scheduled')
    .lte('starts_at', now)
    .limit(50);
  let activated = 0;
  for (const row of data || []) {
    const id = String((row as { id?: string }).id || '');
    if (!id) continue;
    await admin
      .from('resource_allocations')
      .update({ status: 'active', updated_at: now })
      .eq('id', id);
    if (!(await allocationWasApplied(admin, id))) {
      await applyAllocationEndResource(admin, row as Record<string, unknown>, 'grant');
      await writeEvent(admin, id, 'applied', { remaining: Number((row as { remaining?: number }).remaining || 0) });
    }
    activated += 1;
  }
  return activated;
}

export async function listAllocations(
  admin: AllocClient,
  opts: { recipientUserId?: string | null; resourceKind?: string | null; q?: string | null; limit?: number } = {}
) {
  await activateDueAllocations(admin);
  let query = admin
    .from('resource_allocations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(opts.limit || 200);
  if (opts.recipientUserId) query = query.eq('recipient_user_id', opts.recipientUserId);
  if (opts.resourceKind) query = query.eq('resource_kind', opts.resourceKind);
  const { data, error } = await query;
  if (error) throw new Error('Allocations could not be loaded');
  const needle = String(opts.q || '').trim().toLowerCase();
  return (data || [])
    .map((row: Record<string, unknown>) => ({
      ...row,
      status: allocationStatus(row as never),
    }))
    .filter((row: Record<string, unknown>) => {
      if (!needle) return true;
      const hay = `${row.recipient_user_id} ${row.resource_kind} ${row.reason} ${row.status} ${row.granted_by_email || ''}`.toLowerCase();
      return hay.includes(needle);
    });
}

export async function loadAllocationEvents(admin: AllocClient, allocationId: string) {
  const { data, error } = await admin
    .from('resource_allocation_events')
    .select('*')
    .eq('allocation_id', allocationId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error('Allocation audit could not be loaded');
  return data || [];
}

export function scopedAllocationKinds(role: string): AllocationResource[] | null {
  if (role === 'master') return null;
  if (role === 'billing_admin') return ['credits', 'wallet'];
  if (role === 'ops_admin') return ['cloud', 'storage', 'bandwidth', 'api_calls'];
  if (role === 'support_admin') return ['seats', 'iam'];
  return [];
}
