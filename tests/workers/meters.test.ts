import { describe, expect, it } from 'vitest';
import { loadWorkerMeters } from '@/lib/workers/meters';

type CountResult = { count: number | null; error: unknown };
type ListResult = { data: unknown; error: unknown };

function thenable<T>(value: T) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = self;
  chain.eq = self;
  chain.in = self;
  chain.gte = self;
  chain.limit = async () => value;
  chain.then = (resolve: (value: T) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(value).then(resolve, reject);
  return chain;
}

function client(opts: {
  counts: Record<string, CountResult>;
  list: ListResult;
}) {
  return {
    from: () => ({
      select: (_cols: string, options?: { count?: string; head?: boolean }) => {
        if (options?.head) {
          let workerId = '';
          const chain = thenable({ count: 0, error: null } as CountResult);
          chain.eq = (_col: string, value: string) => {
            workerId = value;
            return chain;
          };
          chain.then = (resolve: (value: CountResult) => unknown, reject?: (reason: unknown) => unknown) =>
            Promise.resolve(opts.counts[workerId] || { count: 0, error: null }).then(resolve, reject);
          return chain;
        }
        return thenable(opts.list);
      },
    }),
  } as never;
}

describe('worker meters from cloud_worker_logs', () => {
  it('returns null totals when no workers are stored', async () => {
    const result = await loadWorkerMeters(client({ counts: {}, list: { data: [], error: null } }), []);
    expect(result.totals.requests24h).toBeNull();
    expect(result.byId.size).toBe(0);
  });

  it('counts stored logs and keeps empty workers at zero', async () => {
    const result = await loadWorkerMeters(
      client({
        counts: {
          'w-1': { count: 2, error: null },
          'w-2': { count: 0, error: null },
        },
        list: {
          data: [
            { worker_id: 'w-1', status_code: 200, duration_ms: 10 },
            { worker_id: 'w-1', status_code: 500, duration_ms: 30 },
          ],
          error: null,
        },
      }),
      ['w-1', 'w-2'],
    );
    expect(result.byId.get('w-1')).toEqual({ requests24h: 2, latencyMs: 20, errorRate: 0.5 });
    expect(result.byId.get('w-2')).toEqual({ requests24h: 0, latencyMs: null, errorRate: null });
    expect(result.totals.requests24h).toBe(2);
  });

  it('keeps meters null when the log query fails', async () => {
    const result = await loadWorkerMeters(
      client({
        counts: { 'w-1': { count: null, error: { message: 'unavailable' } } },
        list: { data: [], error: null },
      }),
      ['w-1'],
    );
    expect(result.totals.requests24h).toBeNull();
    expect(result.byId.size).toBe(0);
  });
});
