/** Fire stored worker cron triggers on this control plane. Not a global isolate fleet. */

import { sql } from '@/lib/zerotrust/db';
import { cronMatches } from '@/lib/workers/triggers';
import { cronInvokeHeaders, recordTriggerFire } from '@/lib/workers/triggerRuntime';

export { cronFieldMatches, cronMatches, nextCronFire } from '@/lib/workers/triggers';

function invokeBase(): string {
  const port = process.env.PORT || '3000';
  return (process.env.WORKER_CRON_INVOKE_URL || `http://127.0.0.1:${port}`).replace(/\/+$/, '');
}

type CronRow = {
  id: string;
  worker_id: string;
  name: string;
  schedule_or_resource: string;
  status: string | null;
  last_fired_at: string | null;
  enabled: boolean | null;
};

async function loadCronRows(): Promise<CronRow[]> {
  const withEnabled = await sql<CronRow>(
    `SELECT t.id, t.worker_id, w.name, t.schedule_or_resource, w.status, t.last_fired_at, t.enabled
     FROM public.cloud_worker_triggers t
     JOIN public.cloud_workers w ON w.id = t.worker_id
     WHERE t.trigger_type = 'cron'`,
  ).catch(() => null);
  if (withEnabled) return withEnabled;
  const withLast = await sql<CronRow>(
    `SELECT t.id, t.worker_id, w.name, t.schedule_or_resource, w.status, t.last_fired_at, true AS enabled
     FROM public.cloud_worker_triggers t
     JOIN public.cloud_workers w ON w.id = t.worker_id
     WHERE t.trigger_type = 'cron'`,
  ).catch(() => null);
  if (withLast) return withLast;
  return sql<CronRow>(
    `SELECT t.id, t.worker_id, w.name, t.schedule_or_resource, w.status, NULL::timestamptz AS last_fired_at, true AS enabled
     FROM public.cloud_worker_triggers t
     JOIN public.cloud_workers w ON w.id = t.worker_id
     WHERE t.trigger_type = 'cron'`,
  );
}

export async function invokeWorkerPath(workerName: string): Promise<{ status: number; ok: boolean; error: string | null }> {
  try {
    const res = await fetch(`${invokeBase()}/w/${encodeURIComponent(workerName)}/`, {
      method: 'GET',
      headers: cronInvokeHeaders(),
      signal: AbortSignal.timeout(15_000),
    });
    return { status: res.status, ok: res.ok, error: res.ok ? null : `HTTP ${res.status}` };
  } catch {
    return { status: 0, ok: false, error: 'The invoke URL could not be reached.' };
  }
}

export async function fireDueWorkerCrons(now = new Date()): Promise<{ fired: number; failed: number; skipped: number }> {
  const rows = await loadCronRows();

  let fired = 0;
  let failed = 0;
  let skipped = 0;
  const minuteKey = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}-${now.getUTCMinutes()}`;

  for (const row of rows) {
    if (row.enabled === false) {
      skipped += 1;
      continue;
    }
    if (String(row.status || '') === 'suspended') {
      skipped += 1;
      continue;
    }
    if (!cronMatches(String(row.schedule_or_resource || ''), now)) {
      skipped += 1;
      continue;
    }
    if (row.last_fired_at) {
      const last = new Date(row.last_fired_at);
      const lastKey = `${last.getUTCFullYear()}-${last.getUTCMonth()}-${last.getUTCDate()}-${last.getUTCHours()}-${last.getUTCMinutes()}`;
      if (lastKey === minuteKey) {
        skipped += 1;
        continue;
      }
    }
    const invoked = await invokeWorkerPath(row.name);
    if (invoked.status === 0) {
      await sql(
        `UPDATE public.cloud_worker_triggers SET last_error = $2, updated_at = now() WHERE id = $1`,
        [row.id, invoked.error],
      ).catch(() => undefined);
      failed += 1;
      continue;
    }
    await recordTriggerFire(row.id, invoked.status, invoked.error);
    await sql(
      `INSERT INTO public.cloud_worker_logs (worker_id, method, path, status_code, message)
       VALUES ($1, 'CRON', $2, $3, $4)`,
      [row.worker_id, `/w/${row.name}/`, invoked.status, `cron ${row.schedule_or_resource}`],
    ).catch(() => undefined);
    if (invoked.ok) fired += 1;
    else failed += 1;
  }
  return { fired, failed, skipped };
}

export async function runWorkerTriggerNow(input: {
  triggerId: string;
  workerId: string;
  workerName: string;
  type: string;
  scheduleOrResource: string;
}): Promise<{ status: number; ok: boolean; error: string | null }> {
  const invoked = await invokeWorkerPath(input.workerName);
  if (invoked.status !== 0) {
    await recordTriggerFire(input.triggerId, invoked.status, invoked.error);
    await sql(
      `INSERT INTO public.cloud_worker_logs (worker_id, method, path, status_code, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        input.workerId,
        input.type === 'cron' ? 'CRON' : 'GET',
        `/w/${input.workerName}/`,
        invoked.status,
        input.type === 'cron' ? `cron ${input.scheduleOrResource} (run now)` : 'http run now',
      ],
    ).catch(() => undefined);
  } else if (input.triggerId) {
    await sql(
      `UPDATE public.cloud_worker_triggers SET last_error = $2, updated_at = now() WHERE id = $1`,
      [input.triggerId, invoked.error],
    ).catch(() => undefined);
  }
  return invoked;
}

const g = globalThis as unknown as { __vhWorkerCron?: ReturnType<typeof setInterval> };

export function startWorkerCronTicker() {
  if (g.__vhWorkerCron) return;
  g.__vhWorkerCron = setInterval(() => {
    void fireDueWorkerCrons().catch(() => undefined);
  }, 30_000);
  if (typeof g.__vhWorkerCron.unref === 'function') g.__vhWorkerCron.unref();
}
