export const CUSTOMER_API_SCOPES = [
  'read',
  'write',
  'dns:read',
  'dns:write',
  'storage:read',
  'storage:write',
  'workers:read',
  'workers:write',
  'pages:read',
  'pages:write',
  'queues:read',
  'queues:write',
  'kv:read',
  'kv:write',
  'tunnel:read',
  'tunnel:write',
] as const;

export type CustomerApiScope = (typeof CUSTOMER_API_SCOPES)[number];

const SCOPE_SET = new Set<string>(CUSTOMER_API_SCOPES);

export function sanitizeCustomerApiScopes(input: unknown): string[] {
  const raw = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/[,\s]+/)
      : [];
  const next: string[] = [];
  for (const item of raw) {
    const scope = String(item || '')
      .trim()
      .toLowerCase();
    if (!SCOPE_SET.has(scope) || next.includes(scope)) continue;
    next.push(scope);
  }
  return next.length ? next : ['read'];
}
