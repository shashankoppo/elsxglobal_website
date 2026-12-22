/**
 * PR-E — request correlation IDs for API → worker → audit trails.
 */
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import {
  CORRELATION_HEADER,
  getCorrelationHeaderName,
  resolveCorrelationId,
} from '@/lib/core/correlation-edge';

export { CORRELATION_HEADER, getCorrelationHeaderName, resolveCorrelationId };

const store = new AsyncLocalStorage<string>();

export function currentCorrelationId(): string | null {
  return store.getStore() ?? null;
}

export function runWithCorrelationId<T>(id: string, fn: () => T): T {
  return store.run(id, fn);
}

export function correlationHeaders(id?: string | null): Record<string, string> {
  const value = id || currentCorrelationId() || randomUUID();
  return { [CORRELATION_HEADER]: value };
}
