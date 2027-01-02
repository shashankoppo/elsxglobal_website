/**
 * PowerDNS RRset helpers. A name+type pair is one set; REPLACE must keep siblings.
 */

export type RrMember = {
  content: string;
  disabled?: boolean;
};

const DOTTED_TYPES = new Set(['CNAME', 'NS', 'PTR', 'MX', 'SRV']);

function stripDot(value: string): string {
  return String(value || '')
    .trim()
    .replace(/\.$/, '')
    .toLowerCase();
}

export function canonicalRrContent(
  type: string,
  content: string,
  priority?: number | null
): string {
  const kind = String(type || '').toUpperCase();
  const raw = String(content || '').trim();
  if (kind === 'MX') {
    const withoutPrio = raw.replace(/^\d+\s+/, '');
    const host = stripDot(withoutPrio);
    const prio = priority ?? (raw.match(/^(\d+)\s+/) ? Number(raw.match(/^(\d+)\s+/)?.[1]) : 10);
    return `${prio} ${host}.`;
  }
  if (kind === 'SRV') {
    const parts = raw.split(/\s+/);
    if (parts.length >= 4) {
      return `${parts[0]} ${parts[1]} ${parts[2]} ${stripDot(parts[3])}.`;
    }
    if (parts.length === 3) {
      const prio = priority ?? 0;
      return `${prio} ${parts[0]} ${parts[1]} ${stripDot(parts[2])}.`;
    }
  }
  if (DOTTED_TYPES.has(kind) || kind === 'CNAME' || kind === 'NS' || kind === 'PTR') {
    return `${stripDot(raw)}.`;
  }
  if (kind === 'TXT') return raw;
  return stripDot(raw) === raw.toLowerCase() ? raw : raw;
}

export function sameRrMember(left: string, right: string): boolean {
  return stripDot(left).replace(/\s+/g, ' ') === stripDot(right).replace(/\s+/g, ' ');
}

export function mergeRrset(existing: RrMember[], next: RrMember): RrMember[] {
  const kept = existing.filter((row) => !sameRrMember(row.content, next.content));
  return [...kept, { content: next.content, disabled: Boolean(next.disabled) }];
}

export function removeRrMember(existing: RrMember[], content: string): RrMember[] {
  return existing.filter((row) => !sameRrMember(row.content, content));
}

export function cnameConflict(
  records: Array<{ id?: string; type: string; name: string }>,
  candidate: { id?: string; type: string; name: string }
): string | null {
  const name = candidate.name;
  const others = records.filter((row) => row.name === name && row.id !== candidate.id);
  if (candidate.type === 'CNAME' && others.length > 0) {
    return 'A CNAME cannot share a name with other records.';
  }
  if (candidate.type !== 'CNAME' && others.some((row) => row.type === 'CNAME')) {
    return 'This name already has a CNAME. Remove it before adding other types.';
  }
  return null;
}
