/**
 * Postgres orchestration outbox — Temporal substitute (ADR-007).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export type JobState = 'pending' | 'running' | 'completed' | 'failed' | 'dead_letter';

export interface OrchestrationJob {
  id: string;
  job_type: string;
  state: JobState;
  attempts: number;
  max_attempts: number;
  next_run_at: string;
  step_checkpoint: Record<string, unknown>;
  payload: Record<string, unknown>;
  idempotency_key: string;
  last_error: string | null;
}

export async function enqueueJob(
  admin: SupabaseClient,
  opts: {
    jobType: string;
    idempotencyKey: string;
    payload: Record<string, unknown>;
    checkpoint?: Record<string, unknown>;
  }
): Promise<OrchestrationJob | null> {
  const { data, error } = await admin
    .from('orchestration_jobs')
    .upsert(
      {
        job_type: opts.jobType,
        idempotency_key: opts.idempotencyKey,
        payload: opts.payload,
        step_checkpoint: opts.checkpoint || {},
        state: 'pending',
        next_run_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'idempotency_key', ignoreDuplicates: true }
    )
    .select('*')
    .maybeSingle();

  if (error) {
    const { data: existing } = await admin
      .from('orchestration_jobs')
      .select('*')
      .eq('idempotency_key', opts.idempotencyKey)
      .maybeSingle();
    return (existing as OrchestrationJob | null) ?? null;
  }
  const job = (data as OrchestrationJob | null) ?? null;
  if (job) {
    try {
      const { createDomainEvent } = await import('@vaulthost/contracts');
      const { getEventTransport } = await import('@/lib/events/bus');
      const tenantId = String(
        (opts.payload.tenantId as string | undefined) ||
          (opts.payload.userId as string | undefined) ||
          'system'
      );
      await getEventTransport().publish(
        createDomainEvent({
          type: `outbox.${opts.jobType}`,
          tenantId,
          payload: { jobId: job.id, jobType: opts.jobType, idempotencyKey: opts.idempotencyKey },
          correlationId: opts.idempotencyKey,
        })
      );
    } catch {
      /* event fan-out must not fail enqueue */
    }
  }
  return job;
}

export async function claimJobs(admin: SupabaseClient, limit = 5): Promise<OrchestrationJob[]> {
  const { data, error } = await admin.rpc('claim_orchestration_jobs', { p_limit: limit });
  if (error) return [];
  return (data || []) as OrchestrationJob[];
}

export async function completeJob(admin: SupabaseClient, jobId: string, checkpoint?: Record<string, unknown>) {
  await admin
    .from('orchestration_jobs')
    .update({
      state: 'completed',
      step_checkpoint: checkpoint || {},
      updated_at: new Date().toISOString(),
      last_error: null,
    })
    .eq('id', jobId);
}

export async function failJob(
  admin: SupabaseClient,
  job: OrchestrationJob,
  message: string,
  backoffSeconds = 30
) {
  const dead = job.attempts >= job.max_attempts;
  const next = new Date(Date.now() + backoffSeconds * Math.max(1, job.attempts) * 1000).toISOString();
  await admin
    .from('orchestration_jobs')
    .update({
      state: dead ? 'dead_letter' : 'failed',
      last_error: message.slice(0, 2000),
      next_run_at: next,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);
}

export async function requeueJob(admin: SupabaseClient, jobId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('orchestration_jobs')
    .update({
      state: 'pending',
      attempts: 0,
      next_run_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .in('state', ['failed', 'dead_letter'])
    .select('id')
    .maybeSingle();
  return !error && Boolean(data?.id);
}

/** Claim one known job after staff retry. Returns null when another worker already took it. */
export async function claimJobById(admin: SupabaseClient, jobId: string): Promise<OrchestrationJob | null> {
  const { data: current } = await admin
    .from('orchestration_jobs')
    .select('*')
    .eq('id', jobId)
    .maybeSingle();
  if (!current) return null;
  const job = current as OrchestrationJob;
  if (job.state !== 'pending' && job.state !== 'failed') return null;
  const { data, error } = await admin
    .from('orchestration_jobs')
    .update({
      state: 'running',
      attempts: job.attempts + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .in('state', ['pending', 'failed'])
    .select('*')
    .maybeSingle();
  if (error || !data) return null;
  return data as OrchestrationJob;
}

export async function enqueueOrderPostClaim(
  admin: SupabaseClient,
  orderId: string,
  extra?: Record<string, unknown>
) {
  return enqueueJob(admin, {
    jobType: 'order.post_claim',
    idempotencyKey: `order.post_claim:${orderId}`,
    payload: { orderId, ...extra },
    checkpoint: { step: 'queued' },
  });
}
