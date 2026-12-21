/**
 * Honest capacity plane for the agent runtime.
 * Process-local concurrency + LiteLLM circuit breaker + model pool —
 * not a fake global PoP count. Survives provider blips better than a naked fetch.
 */

export type CircuitState = 'closed' | 'open' | 'half_open';

type CircuitBreaker = {
  failures: number;
  openedAt: number;
  state: CircuitState;
};

const DEFAULT_MAX_CONCURRENT = Math.max(
  2,
  Math.min(32, Number(process.env.AGENT_MAX_CONCURRENT || 8) || 8)
);
const FAILURE_THRESHOLD = Math.max(1, Number(process.env.AGENT_CIRCUIT_FAILURES || 2) || 2);
const OPEN_MS = Math.max(5_000, Number(process.env.AGENT_CIRCUIT_OPEN_MS || 30_000) || 30_000);

let inFlight = 0;
const waiters: Array<() => void> = [];
const circuits = new Map<string, CircuitBreaker>();

/**
 * Static fallback aliases only — live chat prefers LiteLLM /models via resolveLiveModelPool.
 * Keep short chat-oriented ids; never claim these are healthy until Probe/Sync succeeds.
 */
export const AGENT_MODEL_POOL = [
  'gpt-4o-mini',
  'gemini-2.0-flash',
  'claude-3-haiku',
  'grok-code-fast',
  'llama-3.3-70b',
] as const;

export function getCapacitySnapshot() {
  return {
    maxConcurrent: DEFAULT_MAX_CONCURRENT,
    inFlight,
    queued: waiters.length,
    circuits: Object.fromEntries(
      [...circuits.entries()].map(([k, v]) => [k, { state: v.state, failures: v.failures }])
    ),
    modelPool: [...AGENT_MODEL_POOL],
    note: 'Process-local capacity. Global hyperscaler PoP counts are not claimed.',
  };
}

export async function withAgentCapacity<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= DEFAULT_MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  inFlight += 1;
  try {
    return await fn();
  } finally {
    inFlight -= 1;
    const next = waiters.shift();
    if (next) next();
  }
}

function getCircuit(key: string): CircuitBreaker {
  let c = circuits.get(key);
  if (!c) {
    c = { failures: 0, openedAt: 0, state: 'closed' };
    circuits.set(key, c);
  }
  if (c.state === 'open' && Date.now() - c.openedAt >= OPEN_MS) {
    c.state = 'half_open';
  }
  return c;
}

export function circuitAllows(key: string): boolean {
  const c = getCircuit(key);
  return c.state !== 'open';
}

export function recordCircuitSuccess(key: string): void {
  const c = getCircuit(key);
  c.failures = 0;
  c.state = 'closed';
}

export function recordCircuitFailure(key: string): void {
  const c = getCircuit(key);
  c.failures += 1;
  if (c.failures >= FAILURE_THRESHOLD || c.state === 'half_open') {
    c.state = 'open';
    c.openedAt = Date.now();
  }
}

export function resolveModelPool(preferred?: string): string[] {
  const primary = String(preferred || '').trim();
  const pool = primary
    ? [primary, ...AGENT_MODEL_POOL.filter((m) => m !== primary)]
    : [...AGENT_MODEL_POOL];
  return pool.filter((m) => circuitAllows(`model:${m}`));
}
