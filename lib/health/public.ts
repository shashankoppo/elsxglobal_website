const INTERNAL_LEAK =
  /(?:api-gw|supabase-db|supabase-auth|supabase-rest|auth):(?:\d+)|(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN)|(?:postgres(?:ql)?:\/\/)|(?:column "[^"]+" of relation)|(?:stack trace)|(?:at\s+\S+\s+\()/i;

const HOST_LEAK =
  /\b(?:localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal)(?::\d+)?\b/i;

/** Strip internals from a public health or status string. */
export function sanitizePublicDetail(value: unknown, fallback = 'probe unread'): string {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  if (INTERNAL_LEAK.test(text) || HOST_LEAK.test(text)) return fallback;
  return text.slice(0, 240);
}

export function publicHealthBody(status: string, vaultModule?: string | null) {
  return {
    status: status === 'healthy' ? 'healthy' : 'degraded',
    ...(vaultModule ? { module: vaultModule } : {}),
  };
}

export function payloadLeaksInternal(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return INTERNAL_LEAK.test(text) || HOST_LEAK.test(text) || /api-gw:8000|supabase-db:5432/.test(text);
}
