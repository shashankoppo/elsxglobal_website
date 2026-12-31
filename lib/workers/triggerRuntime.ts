/** Server-side trigger runtime checks. Invoke and cron use these; the leaf does not. */

import crypto from 'crypto';
import { sql } from '@/lib/zerotrust/db';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function cronInvokeHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'x-vaulthost-cron': '1' };
  const secret = process.env.ADMIN_SECRET;
  if (secret) headers['x-vaulthost-cron-secret'] = secret;
  return headers;
}

export function isTrustedCronInvoke(headers: Headers): boolean {
  return timingSafeSecret(headers.get('x-vaulthost-cron-secret'), process.env.ADMIN_SECRET);
}

export async function workerHttpTriggerEnabled(workerId: string): Promise<boolean> {
  const rows = await sql<{ enabled: boolean | null }>(
    `SELECT enabled
     FROM public.cloud_worker_triggers
     WHERE worker_id = $1 AND trigger_type = 'http'
     ORDER BY created_at DESC
     LIMIT 1`,
    [workerId],
  ).catch(() => [] as { enabled: boolean | null }[]);
  if (rows.length === 0) return true;
  return rows[0].enabled !== false;
}

export async function recordTriggerFire(
  triggerId: string,
  statusCode: number | null,
  errorText: string | null,
): Promise<void> {
  await sql(
    `UPDATE public.cloud_worker_triggers
     SET last_fired_at = now(),
         last_status_code = $2,
         last_error = $3,
         updated_at = now()
     WHERE id = $1`,
    [triggerId, statusCode, errorText],
  ).catch(async () => {
    await sql(`UPDATE public.cloud_worker_triggers SET last_fired_at = now() WHERE id = $1`, [triggerId]).catch(
      () => undefined,
    );
  });
}
