/**
 * Runs durable post-claim steps from orchestration_jobs.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { claimJobById, claimJobs, completeJob, failJob, requeueJob, type OrchestrationJob } from './outbox';
import { accrueCommissionForOrder } from '@/lib/modules/reseller/ledger';
import { getOrderDto, orderTotalToPaise } from '@/lib/modules/billing/orders';
import { getResellerById } from '@/lib/modules/reseller/service';

async function runOrderPostClaim(admin: SupabaseClient, job: OrchestrationJob): Promise<void> {
  const orderId = String(job.payload.orderId || '');
  if (!orderId) throw new Error('missing orderId');

  const order = await getOrderDto(admin, orderId);
  if (!order) throw new Error('order-missing');

  const checkpoint = { ...(job.step_checkpoint || {}) };

  if (!checkpoint.commission_done && order.reseller_id) {
    const reseller = await getResellerById(admin, order.reseller_id);
    if (reseller && reseller.settlement_mode === 'commission_payout') {
      await accrueCommissionForOrder(admin, {
        resellerId: reseller.id,
        orderId: order.id,
        orderTotalPaise: orderTotalToPaise(order.total),
        marginPercent: Number(reseller.margin_percent || 0),
      });
    }
    checkpoint.commission_done = true;
  }

  if (!checkpoint.webhook_paid_done && order.reseller_id) {
    const { dispatchResellerWebhook } = await import('@/lib/modules/reseller/webhooks');
    await dispatchResellerWebhook(admin, {
      resellerId: order.reseller_id,
      event: 'order.paid',
      data: {
        order_id: order.id,
        total: order.total,
        plan_name: order.plan_name,
        user_id: order.user_id,
      },
    });
    checkpoint.webhook_paid_done = true;
  }

  await completeJob(admin, job.id, checkpoint);
}

async function runClaimedJob(admin: SupabaseClient, job: OrchestrationJob): Promise<boolean> {
  try {
    if (job.job_type === 'order.post_claim') {
      await runOrderPostClaim(admin, job);
    } else {
      await failJob(admin, job, `Unknown job_type ${job.job_type}`);
      return false;
    }
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'job-failed';
    await failJob(admin, job, msg);
    return false;
  }
}

export async function processOrchestrationJob(
  admin: SupabaseClient,
  jobId: string
): Promise<{ ok: boolean; processed: number; error?: string }> {
  const requeued = await requeueJob(admin, jobId);
  if (!requeued) {
    return { ok: false, processed: 0, error: 'That job is not in failed or dead_letter, so it was not retried' };
  }
  const claimed = await claimJobById(admin, jobId);
  if (!claimed) {
    return { ok: false, processed: 0, error: 'The job was requeued but could not be claimed for retry' };
  }
  const done = await runClaimedJob(admin, claimed);
  return done
    ? { ok: true, processed: 1 }
    : { ok: false, processed: 0, error: claimed.last_error || 'Retry ran and the job failed again' };
}

async function reclaimStuckJobs(admin: SupabaseClient): Promise<void> {
  const stale = new Date(Date.now() - 15 * 60_000).toISOString();
  await admin
    .from('orchestration_jobs')
    .update({
      state: 'failed',
      last_error: 'Reclaimed after worker timeout',
      next_run_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('state', 'running')
    .lt('updated_at', stale);
}

export async function processOrchestrationBatch(admin: SupabaseClient, limit = 5): Promise<number> {
  await reclaimStuckJobs(admin);
  const jobs = await claimJobs(admin, limit);
  let done = 0;
  for (const job of jobs) {
    if (await runClaimedJob(admin, job)) done += 1;
  }
  return done;
}
