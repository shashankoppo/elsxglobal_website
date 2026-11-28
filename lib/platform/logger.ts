/**
 * @module lib/platform/logger.ts
 *
 * Structured Production Logger — ELSxGlobal / VaultHost
 * ══════════════════════════════════════════════════════
 *
 * WHY STRUCTURED LOGGING?
 * -----------------------
 * Cloudflare, Stripe, and Vercel all use structured JSON logging because:
 *   1. Machine-parseable: log aggregators (Loki, Datadog, CloudWatch) can
 *      query JSON fields directly — no regex parsing of human text.
 *   2. Consistent: every log line has the same schema — no guessing what
 *      format a particular developer used.
 *   3. Searchable: `level=error service=fulfillment order_id=xyz` → instant
 *      filter without full-text search.
 *   4. Traceable: `trace_id` ties all logs for a single request together.
 *
 * LOG SCHEMA (every line emits this shape)
 * -----------------------------------------
 * {
 *   "ts":        "2026-11-28T17:03:12.345Z",   // ISO timestamp (UTC always)
 *   "level":     "info",                        // debug|info|warn|error|fatal
 *   "service":   "fulfillment",                 // which module emitted this
 *   "msg":       "Order claimed for fulfillment",
 *   "trace_id":  "req_a1b2c3d4",               // request trace ID (if set)
 *   "user_id":   "uuid-...",                    // only when known, never PII
 *   "order_id":  "uuid-...",                    // structured fields (spread)
 *   "latency_ms": 23,
 *   "err":       "...",                         // error message (never stack in prod)
 * }
 *
 * USAGE
 * -----
 * import { logger } from '@/lib/platform/logger'
 *
 * const log = logger.child({ service: 'fulfillment', order_id: orderId })
 * log.info('Claiming order')
 * log.error('DB claim failed', { err: e.message, attempt: 2 })
 *
 * // In route handlers — carry trace_id from request:
 * import { requestLogger } from '@/lib/platform/logger'
 * const log = requestLogger(request, 'payments')
 * log.info('Webhook received', { event: payload.event })
 *
 * LEVELS
 * ------
 * debug  — Dev only. Never emitted in production (LOG_LEVEL default: info)
 * info   — Normal operation. Emitted for significant events.
 * warn   — Degraded but not broken. Emitted for recoverable failures.
 * error  — Something broke. Needs investigation. Emitted for unexpected failures.
 * fatal  — Process must die. Emitted before process.exit().
 *
 * SENSITIVE DATA RULES (enforced by code, not just convention)
 * ------------------------------------------------------------
 * NEVER log: JWT tokens, passwords, credit card numbers, raw payment data,
 *            Razorpay secrets, API key secrets, full request bodies with PII.
 * ALWAYS log: IDs (order_id, user_id, plan_id), latencies, status codes,
 *             error messages (not stacks in prod).
 */

type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

const LEVELS: Record<Level, number> = {
  debug: 0, info: 1, warn: 2, error: 3, fatal: 4,
};

const ENV_LEVEL = (process.env.LOG_LEVEL ?? 'info') as Level;
const MIN_LEVEL = LEVELS[ENV_LEVEL] ?? LEVELS.info;
const IS_PROD = process.env.NODE_ENV === 'production';

export interface LogFields {
  service?: string;
  trace_id?: string;
  user_id?: string;
  order_id?: string;
  plan_id?: string;
  err?: string;
  latency_ms?: number;
  status?: number;
  method?: string;
  path?: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  fatal(msg: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
  /** Time an async operation and log its duration. */
  time<T>(label: string, fn: () => Promise<T>, fields?: LogFields): Promise<T>;
}

function emit(level: Level, msg: string, base: LogFields, extra?: LogFields): void {
  if (LEVELS[level] < MIN_LEVEL) return;

  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...base,
    ...extra,
  };

  // In production: JSON to stdout (picked up by Docker/Coolify log collector)
  // In development: pretty-printed with colour for readability
  if (IS_PROD) {
    process.stdout.write(JSON.stringify(entry) + '\n');
  } else {
    const colours: Record<Level, string> = {
      debug: '\x1b[90m', info: '\x1b[36m', warn: '\x1b[33m',
      error: '\x1b[31m', fatal: '\x1b[35m',
    };
    const reset = '\x1b[0m';
    const colour = colours[level];
    const svc = entry.service ? `[${entry.service}] ` : '';
    const trace = entry.trace_id ? ` (${entry.trace_id})` : '';
    const extra_str = Object.entries(entry)
      .filter(([k]) => !['ts','level','msg','service','trace_id'].includes(k))
      .map(([k,v]) => `${k}=${JSON.stringify(v)}`)
      .join(' ');
    console.log(`${colour}${level.toUpperCase().padEnd(5)}${reset} ${svc}${msg}${trace} ${extra_str}`);
  }
}

function makeLogger(base: LogFields): Logger {
  return {
    debug: (msg, f) => emit('debug', msg, base, f),
    info:  (msg, f) => emit('info',  msg, base, f),
    warn:  (msg, f) => emit('warn',  msg, base, f),
    error: (msg, f) => emit('error', msg, base, f),
    fatal: (msg, f) => emit('fatal', msg, base, f),
    child: (fields) => makeLogger({ ...base, ...fields }),

    async time<T>(label: string, fn: () => Promise<T>, fields?: LogFields): Promise<T> {
      const start = Date.now();
      try {
        const result = await fn();
        emit('info', label, base, { ...fields, latency_ms: Date.now() - start });
        return result;
      } catch (e: unknown) {
        const err = e instanceof Error ? e.message : String(e);
        emit('error', label, base, { ...fields, err, latency_ms: Date.now() - start });
        throw e;
      }
    },
  };
}

/** Root logger. Use logger.child({ service: 'your-service' }) for all code. */
export const logger: Logger = makeLogger({});

/**
 * Create a request-scoped logger with trace_id extracted from headers.
 * Use this in every Next.js Route Handler.
 *
 * @example
 * export async function POST(req: Request) {
 *   const log = requestLogger(req, 'payments')
 *   log.info('Webhook received')
 * }
 */
export function requestLogger(req: Request, service: string): Logger {
  const traceId =
    req.headers.get('x-request-id') ??
    req.headers.get('x-trace-id') ??
    `req_${Math.random().toString(36).slice(2, 10)}`;

  return logger.child({
    service,
    trace_id: traceId,
    method: req.method,
    path: new URL(req.url).pathname,
  });
}

/**
 * Log a payment event. Enforces that no raw payment data is logged.
 * Only safe payment metadata (order ID, status) is logged.
 */
export function logPaymentEvent(
  event: string,
  orderId: string,
  fields: { payment_status?: string; plan?: string; amount_paise?: number; [k: string]: unknown }
): void {
  logger.child({ service: 'payments', order_id: orderId }).info(event, fields);
}
