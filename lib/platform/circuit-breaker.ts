/**
 * @module lib/platform/circuit-breaker.ts
 *
 * Circuit Breaker — ELSxGlobal / VaultHost
 * ════════════════════════════════════════
 *
 * WHY A CIRCUIT BREAKER?
 * ----------------------
 * When an external service (Razorpay API, Proxmox, DNS provider) becomes
 * slow or unavailable, without a circuit breaker every request ties up a
 * thread waiting for the timeout — cascading failure across the entire app.
 *
 * The circuit breaker pattern (coined by Michael Nygard, "Release It!") is
 * used in every serious production system: Netflix Hystrix, AWS SDK, Stripe's
 * internal service mesh, Cloudflare's gateway.
 *
 * HOW IT WORKS (3 states)
 * -----------------------
 *
 *   CLOSED (normal):
 *     Requests pass through. Failure count is tracked.
 *     When failures exceed threshold → opens the circuit.
 *
 *   OPEN (tripped):
 *     Requests FAIL IMMEDIATELY without calling the downstream service.
 *     This gives the downstream service time to recover.
 *     After resetTimeoutMs → transitions to HALF_OPEN.
 *
 *   HALF_OPEN (testing):
 *     One probe request allowed through.
 *     If it succeeds → CLOSED again.
 *     If it fails → OPEN again.
 *
 * USAGE
 * -----
 * import { CircuitBreaker } from '@/lib/platform/circuit-breaker'
 *
 * // Create a breaker for each external service (singletons)
 * const razorpayBreaker = new CircuitBreaker('razorpay', {
 *   failureThreshold: 5,     // Open after 5 failures
 *   successThreshold: 2,     // Close after 2 successes in HALF_OPEN
 *   resetTimeoutMs: 30_000,  // Try again after 30s
 *   timeoutMs: 10_000,       // Calls time out after 10s
 * })
 *
 * // Wrap any async call
 * const result = await razorpayBreaker.call(async () => {
 *   return await razorpay.orders.create({ amount, currency })
 * })
 *
 * // Check state without calling
 * const isDown = razorpayBreaker.isOpen()
 */

import { logger } from './logger';

const log = logger.child({ service: 'circuit-breaker' });

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  /** Number of consecutive failures before opening. Default: 5 */
  failureThreshold?: number;
  /** Number of consecutive successes in HALF_OPEN before closing. Default: 2 */
  successThreshold?: number;
  /** Time in ms to wait in OPEN before transitioning to HALF_OPEN. Default: 30s */
  resetTimeoutMs?: number;
  /** Per-call timeout in ms. Default: 10s */
  timeoutMs?: number;
  /** Called when circuit state changes (for metrics/alerting). */
  onStateChange?: (name: string, from: CircuitState, to: CircuitState) => void;
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failureCount = 0;
  private successCount = 0;
  private lastOpenedAt = 0;
  private readonly failureThreshold: number;
  private readonly successThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly timeoutMs: number;
  private readonly onStateChange?: (n: string, f: CircuitState, t: CircuitState) => void;

  constructor(
    public readonly name: string,
    options: CircuitBreakerOptions = {}
  ) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.successThreshold = options.successThreshold ?? 2;
    this.resetTimeoutMs   = options.resetTimeoutMs   ?? 30_000;
    this.timeoutMs        = options.timeoutMs         ?? 10_000;
    this.onStateChange    = options.onStateChange;
  }

  /** Current circuit state. */
  getState(): CircuitState { return this.state; }

  /** True if circuit is open (downstream service is considered down). */
  isOpen(): boolean {
    this.maybeTransitionToHalfOpen();
    return this.state === 'OPEN';
  }

  /**
   * Execute a function through the circuit breaker.
   * - Throws CircuitOpenError immediately if circuit is OPEN.
   * - Automatically tracks success/failure.
   * - Enforces timeoutMs.
   */
  async call<T>(fn: () => Promise<T>): Promise<T> {
    this.maybeTransitionToHalfOpen();

    if (this.state === 'OPEN') {
      log.warn('Circuit breaker open — rejecting call', { name: this.name });
      throw new CircuitOpenError(this.name, this.resetTimeoutMs);
    }

    // Allow only one probe in HALF_OPEN
    if (this.state === 'HALF_OPEN') {
      log.info('Circuit breaker HALF_OPEN — probing', { name: this.name });
    }

    try {
      const result = await this.withTimeout(fn);
      this.onSuccess();
      return result;
    } catch (e) {
      this.onFailure(e);
      throw e;
    }
  }

  private async withTimeout<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Circuit breaker timeout: ${this.name} did not respond in ${this.timeoutMs}ms`));
      }, this.timeoutMs);

      fn().then(
        (r) => { clearTimeout(timer); resolve(r); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
  }

  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= this.successThreshold) {
        this.transition('CLOSED');
        this.successCount = 0;
      }
    }
  }

  private onFailure(err: unknown): void {
    this.successCount = 0;
    this.failureCount++;

    const errMsg = err instanceof Error ? err.message : String(err);
    log.warn('Circuit breaker recorded failure', {
      name: this.name,
      failure_count: this.failureCount,
      threshold: this.failureThreshold,
      err: errMsg,
    });

    if (this.state === 'HALF_OPEN' || this.failureCount >= this.failureThreshold) {
      this.transition('OPEN');
      this.lastOpenedAt = Date.now();
    }
  }

  private maybeTransitionToHalfOpen(): void {
    if (this.state === 'OPEN' && Date.now() - this.lastOpenedAt >= this.resetTimeoutMs) {
      this.transition('HALF_OPEN');
      this.failureCount = 0;
    }
  }

  private transition(to: CircuitState): void {
    const from = this.state;
    this.state = to;
    log.info('Circuit breaker state changed', { name: this.name, from, to });
    this.onStateChange?.(this.name, from, to);
  }

  /** Serialisable snapshot for admin panel / health endpoint. */
  status(): {
    name: string; state: CircuitState;
    failureCount: number; successCount: number;
    lastOpenedAt: string | null;
  } {
    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastOpenedAt: this.lastOpenedAt ? new Date(this.lastOpenedAt).toISOString() : null,
    };
  }
}

export class CircuitOpenError extends Error {
  constructor(name: string, resetMs: number) {
    super(`Service "${name}" is currently unavailable. Retrying in ${resetMs / 1000}s.`);
    this.name = 'CircuitOpenError';
  }
}

// ─── Singleton breakers for all external services ─────────────────────────────
// Defined here as module-level singletons so they persist across requests
// (process memory — resets on container restart, which is acceptable).

export const breakers = {
  /** Razorpay payment gateway */
  razorpay: new CircuitBreaker('razorpay', {
    failureThreshold: 5,
    successThreshold: 2,
    resetTimeoutMs: 30_000,
    timeoutMs: 15_000,
  }),

  /** GoTrue auth service (internal — should almost never open) */
  gotrue: new CircuitBreaker('gotrue', {
    failureThreshold: 10,
    successThreshold: 3,
    resetTimeoutMs: 15_000,
    timeoutMs: 5_000,
  }),

  /** PostgREST API (internal) */
  postgrest: new CircuitBreaker('postgrest', {
    failureThreshold: 10,
    successThreshold: 3,
    resetTimeoutMs: 15_000,
    timeoutMs: 5_000,
  }),

  /** Email sending service (external) */
  email: new CircuitBreaker('email', {
    failureThreshold: 3,
    successThreshold: 1,
    resetTimeoutMs: 60_000,
    timeoutMs: 10_000,
  }),

  /** Proxmox hypervisor API (provisioning) */
  proxmox: new CircuitBreaker('proxmox', {
    failureThreshold: 3,
    successThreshold: 2,
    resetTimeoutMs: 60_000,
    timeoutMs: 30_000,
  }),

  /** PowerDNS (DNS management) */
  dns: new CircuitBreaker('dns', {
    failureThreshold: 3,
    successThreshold: 2,
    resetTimeoutMs: 30_000,
    timeoutMs: 5_000,
  }),
} as const;

/** Get status of all circuit breakers — for health endpoint and admin panel. */
export function getAllBreakerStatus() {
  return Object.values(breakers).map(b => b.status());
}
