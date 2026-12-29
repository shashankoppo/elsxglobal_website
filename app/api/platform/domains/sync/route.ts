import crypto from 'crypto';
import { err, ok } from '@/lib/core/api-response';
import { runDomainSync } from '@/lib/domains/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request: Request) {
  const expected = process.env.ADMIN_SECRET ?? '';
  const provided = request.headers.get('x-admin-secret') ?? '';
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return err('FORBIDDEN', 'Admin secret required.', { status: 403 });
  }
  try {
    const result = await runDomainSync('cron');
    return result.ok ? ok(result) : err('SYNC_FAILED', result.message, { status: 409 });
  } catch (error) {
    console.error('[domain-sync]', error instanceof Error ? error.message : error);
    return err('UNAVAILABLE', 'Domain sync could not run.', { status: 503 });
  }
}
