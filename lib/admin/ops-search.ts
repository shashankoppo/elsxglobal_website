/**
 * Admin desk search helpers. Strip PostgREST filter metacharacters
 * so global search cannot break `.or()` clauses.
 */

export function sanitizeAdminSearch(raw: unknown): string {
  return String(raw || '')
    .replace(/[%_,.()"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

type AuthUser = { id: string; email?: string | null };

export async function listAuthUsersPaged(
  listUsers: (opts: { page: number; perPage: number }) => Promise<{ data?: { users?: AuthUser[] } | null }>,
  opts?: { maxPages?: number }
): Promise<AuthUser[]> {
  const maxPages = opts?.maxPages ?? 25;
  const out: AuthUser[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const { data } = await listUsers({ page, perPage: 200 });
    const users = data?.users || [];
    out.push(...users);
    if (users.length < 200) break;
  }
  return out;
}

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'lost', 'converted'] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export function isLeadStatus(value: string): value is LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(value);
}

export function deskQueryFromLocation(): { q: string; user: string; id: string } {
  if (typeof window === 'undefined') return { q: '', user: '', id: '' };
  const params = new URLSearchParams(window.location.search);
  return {
    q: String(params.get('q') || '').trim(),
    user: String(params.get('user') || '').trim(),
    id: String(params.get('id') || '').trim(),
  };
}
