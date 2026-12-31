/** Fire stored worker cron triggers on this control plane. Not a global isolate fleet. */

import { sql } from '@/lib/zerotrust/db';

export function cronFieldMatches(field: string, value: number, min: number, max: number): boolean {
  if (field === '*') return true;
  for (const part of field.split(',')) {
    const stepSplit = part.split('/');
    const range = stepSplit[0] || '*';
    const step = stepSplit[1] ? Number(stepSplit[1]) : 1;
    if (!Number.isFinite(step) || step < 1) return false;
    let start = min;
    let end = max;
    if (range !== '*') {
      if (range.includes('-')) {
        const [a, b] = range.split('-').map((item) => Number(item));
        if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
        start = a;
        end = b;
      } else {
        const exact = Number(range);
        if (!Number.isFinite(exact)) return false;
        start = exact;
        end = exact;
      }
    }
    if (value < start || value > end) continue;
    if ((value - start) % step === 0) return true;
  }
  return false;
}

export function cronMatches(expression: string, at: Date): boolean {
  const fields = expression.trim().split(/\s+/);
  const five = fields.length === 6 ? fields.slice(1) : fields;
  if (five.length !== 5) return false;
  const minute = at.getUTCMinutes();
  const hour = at.getUTCHours();
  const day = at.getUTCDate();
  const month = at.getUTCMonth() + 1;
  const weekday = at.getUTCDay();
  return (
    cronFieldMatches(five[0], minute, 0, 59) &&
    cronFieldMatches(five[1], hour, 0, 23) &&
    cronFieldMatches(five[2], day, 1, 31) &&
    cronFieldMatches(five[3], month, 1, 12) &&
    cronFieldMatches(five[4], weekday, 0, 6)
  );
}

function invokeBase(): string {
  const port = process.env.PORT || '3000';
  return (process.env.WORKER_CRON_INVOKE_URL || `http://127.0.0.1:${port}`).replace(/\/+$/, '');
}

export async function fireDueWorkerCrons(now = new Date()): Promise<{ fired: number; failed: number; skipped: number }> {
  const rows = await sql<{
    id: string;
    worker_id: string;
    name: string;
    schedule_or_resource: string;
    status: string | null;
    last_fired_at: string | null;
  }>(
    `SELECT t.id, t.worker_id, w.name, t.schedule_or_resource, w.status, t.last_fired_at
     FROM public.cloud_worker_triggers t
     JOIN public.cloud_workers w ON w.id = t.worker_id
     WHERE t.trigger_type = 'cron'`,
  ).catch(async () =>
    sql<{
      id: string;
      worker_id: string;
      name: string;
      schedule_or_resource: string;
      status: string | null;
      last_fired_at: string | null;
    }>(
      `SELECT t.id, t.worker_id, w.name, t.schedule_or_resource, w.status, NULL::timestamptz AS last_fired_at
       FROM public.cloud_worker_triggers t
       JOIN public.cloud_workers w ON w.id = t.worker_id
       WHERE t.trigger_type = 'cron'`,
    ),
  );

  let fired = 0;
  let failed = 0;
  let skipped = 0;
  const minuteKey = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}-${now.getUTCMinutes()}`;

  for (const row of rows) {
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
    try {
      const res = await fetch(`${invokeBase()}/w/${encodeURIComponent(row.name)}/`, {
        method: 'GET',
        headers: { 'x-vaulthost-cron': '1' },
        signal: AbortSignal.timeout(15_000),
      });
      await sql(
        `UPDATE public.cloud_worker_triggers SET last_fired_at = now() WHERE id = $1`,
        [row.id],
      ).catch(() => undefined);
      await sql(
        `INSERT INTO public.cloud_worker_logs (worker_id, method, path, status_code, message)
         VALUES ($1, 'CRON', $2, $3, $4)`,
        [row.worker_id, `/w/${row.name}/`, res.status, `cron ${row.schedule_or_resource}`],
      ).catch(() => undefined);
      if (res.ok) fired += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { fired, failed, skipped };
}

const g = globalThis as unknown as { __vhWorkerCron?: ReturnType<typeof setInterval> };

export function startWorkerCronTicker() {
  if (g.__vhWorkerCron) return;
  g.__vhWorkerCron = setInterval(() => {
    void fireDueWorkerCrons().catch(() => undefined);
  }, 30_000);
  if (typeof g.__vhWorkerCron.unref === 'function') g.__vhWorkerCron.unref();
}
