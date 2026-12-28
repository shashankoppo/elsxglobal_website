import { describe, expect, it } from 'vitest';
import { haystackMatch, parseListQuery, paginateRows } from '@/lib/admin/listQuery';

describe('admin list query', () => {
  it('parses search, status, and pagination', () => {
    const parsed = parseListQuery({ q: 'Ada  Lovelace', status: 'open', limit: 20, offset: 40 });
    expect(parsed.q).toBe('Ada Lovelace');
    expect(parsed.status).toBe('open');
    expect(parsed.limit).toBe(20);
    expect(parsed.offset).toBe(40);
  });

  it('matches combined search fields and paginates after filter', () => {
    const rows = [
      { email: 'ada@example.com', status: 'open' },
      { email: 'bob@example.com', status: 'closed' },
    ];
    const matched = rows.filter((row) => haystackMatch(row, 'ada', ['email']) && row.status === 'open');
    expect(matched).toHaveLength(1);
    expect(paginateRows(matched, 0, 10).total).toBe(1);
  });
});
