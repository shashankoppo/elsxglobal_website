/**
 * Edge-safe correlation IDs for Next.js middleware.
 * Keep this file free of Node-only imports so Edge middleware can load it.
 */
export const CORRELATION_HEADER = 'x-correlation-id';

export function getCorrelationHeaderName(): string {
  return CORRELATION_HEADER;
}

/** Resolve inbound header or mint a new id using Web Crypto. */
export function resolveCorrelationId(inbound: string | null | undefined): string {
  const trimmed = (inbound || '').trim();
  if (trimmed.length >= 8 && trimmed.length <= 128) return trimmed;
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  return `corr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
