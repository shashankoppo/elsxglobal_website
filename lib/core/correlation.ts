/**
 * PR-E — request correlation IDs for API → worker → audit trails.
 */
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';

const CORRELATION_HEADER = 'x-correlation-id';

const store = new AsyncLocalStorage<string>();

export function getCorrelationHeaderName(): string {
  return CORRELATION_HEADER;
}

export function currentCorrelationId(): string | null {
  return store.getStore() ?? null;
}

export function runWithCorrelationId<T>(id: string, fn: () => T): T {
  return store.run(id, fn);
}

/** Resolve inbound header or mint a new id. */
export function resolveCorrelationId(inbound: string | null | undefined): string {
  const trimmed = (inbound || '').trim();
  if (trimmed.length >= 8 && trimmed.length <= 128) return trimmed;
  return randomUUID();
}

export function correlationHeaders(id?: string | null): Record<string, string> {
  const value = id || currentCorrelationId() || randomUUID();
  return { [CORRELATION_HEADER]: value };
}
