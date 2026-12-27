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
  return /^[0-9a-f-]{8,36}$/i.test(value);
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
