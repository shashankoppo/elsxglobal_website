/**
 * Retrying transport for Supabase REST and Auth reads.
 * Only idempotent GET/HEAD requests are retried, so a write is never applied twice.
 */

const RETRY_STATUS = new Set([429, 502, 503, 504]);
const MAX_RETRIES = 2;

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

function backoff(attempt: number): number {
  const base = 80 * 3 ** attempt;
  return base + Math.floor(Math.random() * base);
}

export function isRetryableRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  const method = String(init?.method || request?.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  const url = request ? request.url : String(input);
  return url.includes('/rest/v1/') || url.includes('/auth/v1/user');
}

export const resilientFetch: typeof fetch = async (input, init) => {
  if (!isRetryableRequest(input, init)) return fetch(input, init);
  const signal = init?.signal;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(input, init);
      if (attempt >= MAX_RETRIES || !RETRY_STATUS.has(res.status) || signal?.aborted) return res;
      await res.body?.cancel().catch(() => undefined);
    } catch (err) {
      if (attempt >= MAX_RETRIES || signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
    await sleep(backoff(attempt), signal);
  }
};
