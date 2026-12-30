/**
 * Process-local request budget for payment and checkout routes.
 * Coolify fronts Next.js, so the Supabase nginx zones never see these paths.
 * Single-instance ceiling; fail closed when the window is exhausted.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
};

export function clientIpFromHeaders(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip')?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function consumeRateLimitAsync(
  key: string,
  opts: { limit: number; windowMs: number }
): Promise<RateLimitResult> {
  try {
    const { redisCommand, redisPing } = await import('@/lib/oss/redis');
    if (await redisPing()) {
      const windowSec = Math.max(1, Math.ceil(opts.windowMs / 1000));
      const redisKey = `vhrl:${key}`;
      const count = await redisCommand(['INCR', redisKey]);
      if (typeof count === 'number') {
        if (count === 1) await redisCommand(['EXPIRE', redisKey, String(windowSec)]);
        if (count > opts.limit) {
          return { ok: false, remaining: 0, retryAfterSec: windowSec };
        }
        return { ok: true, remaining: Math.max(0, opts.limit - count), retryAfterSec: windowSec };
      }
    }
  } catch {
    /* process-local fallback */
  }
  return consumeRateLimit(key, opts);
}

export function consumeRateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): RateLimitResult {
  const now = Date.now();
  if (buckets.size > 10_000) {
    buckets.forEach((bucket, id) => {
      if (now >= bucket.resetAt) buckets.delete(id);
    });
    if (buckets.size > 50_000) buckets.clear();
  }
  const current = buckets.get(key);
  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true, remaining: opts.limit - 1, retryAfterSec: Math.ceil(opts.windowMs / 1000) };
  }
  if (current.count >= opts.limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  return {
    ok: true,
    remaining: opts.limit - current.count,
    retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

export function paymentRateLimitKey(pathname: string, ip: string): string {
  return `${pathname}:${ip}`;
}

export const PAYMENT_RATE_LIMIT = { limit: 20, windowMs: 60_000 };
export const CHECKOUT_RATE_LIMIT = { limit: 8, windowMs: 60_000 };
export const WEBHOOK_RATE_LIMIT = { limit: 120, windowMs: 60_000 };
export const PUBLIC_DATA_RATE_LIMIT = { limit: 1200, windowMs: 60_000 };

export function __resetRateLimitForTests(): void {
  buckets.clear();
}
