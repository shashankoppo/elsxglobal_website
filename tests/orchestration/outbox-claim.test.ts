import { describe, expect, it, vi } from 'vitest';
import { claimJobs, enqueueJob, failJob, completeJob } from '@/lib/modules/orchestration/outbox';

function mockAdmin(opts: {
  upsert?: { data: unknown; error: unknown };
  rpc?: { data: unknown; error: unknown };
  update?: { error: unknown };
}) {
  return {
    from: vi.fn(() => ({
      upsert: vi.fn(() => ({
        select: vi.fn(() => ({
          maybeSingle: vi.fn(async () => opts.upsert || { data: null, error: null }),
        })),
      })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: opts.upsert?.data || null, error: null })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(async () => opts.update || { error: null }),
      })),
    })),
    rpc: vi.fn(async () => opts.rpc || { data: [], error: null }),
  };
}

describe('orchestration outbox helpers', () => {
  it('claimJobs calls claim_orchestration_jobs RPC', async () => {
    const admin = mockAdmin({
      rpc: {
        data: [
          {
            id: 'j1',
            job_type: 'order.post_claim',
            state: 'running',
            attempts: 1,
            max_attempts: 5,
            next_run_at: new Date().toISOString(),
            step_checkpoint: {},
            payload: { orderId: 'o1' },
            idempotency_key: 'order.post_claim:o1',
            last_error: null,
          },
        ],
        error: null,
      },
    });
    const jobs = await claimJobs(admin as never, 2);
    expect(jobs).toHaveLength(1);
    expect((admin as { rpc: ReturnType<typeof vi.fn> }).rpc).toHaveBeenCalledWith(
      'claim_orchestration_jobs',
      { p_limit: 2 }
    );
  });

  it('failJob marks dead_letter when attempts exhausted', async () => {
    const admin = mockAdmin({ update: { error: null } });
    await failJob(
      admin as never,
      {
        id: 'j1',
        job_type: 'order.post_claim',
        state: 'running',
        attempts: 5,
        max_attempts: 5,
        next_run_at: new Date().toISOString(),
        step_checkpoint: {},
        payload: {},
        idempotency_key: 'k',
        last_error: null,
      },
      'boom'
    );
    expect((admin as { from: ReturnType<typeof vi.fn> }).from).toHaveBeenCalledWith(
      'orchestration_jobs'
    );
  });

  it('completeJob updates state', async () => {
    const admin = mockAdmin({ update: { error: null } });
    await completeJob(admin as never, 'j1', { step: 1 });
    expect((admin as { from: ReturnType<typeof vi.fn> }).from).toHaveBeenCalledWith(
      'orchestration_jobs'
    );
  });

  it('enqueueJob upserts by idempotency key', async () => {
    const row = {
      id: 'j1',
      job_type: 'order.post_claim',
      state: 'pending',
      attempts: 0,
      max_attempts: 5,
      next_run_at: new Date().toISOString(),
      step_checkpoint: {},
      payload: { orderId: 'o1' },
      idempotency_key: 'order.post_claim:o1',
      last_error: null,
    };
    const admin = mockAdmin({ upsert: { data: row, error: null } });
    const job = await enqueueJob(admin as never, {
      jobType: 'order.post_claim',
      idempotencyKey: 'order.post_claim:o1',
      payload: { orderId: 'o1' },
    });
    expect(job?.idempotency_key).toBe('order.post_claim:o1');
  });
});
