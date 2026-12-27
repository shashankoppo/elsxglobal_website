import { describe, expect, it } from 'vitest';
import { isLeadStatus, isUuidLike, sanitizeAdminSearch } from '@/lib/admin/ops-search';

describe('admin ops search helpers', () => {
  it('strips PostgREST filter metacharacters', () => {
    expect(sanitizeAdminSearch('acme%,or(id.eq.1)')).toBe('acme or id eq 1');
    expect(sanitizeAdminSearch('  plans  ')).toBe('plans');
  });

  it('accepts lead statuses and uuid-like ids', () => {
    expect(isLeadStatus('qualified')).toBe(true);
    expect(isLeadStatus('spam')).toBe(false);
    expect(isUuidLike('2abcaae0-1111-4111-8111-111111111111')).toBe(true);
    expect(isUuidLike('wordpress')).toBe(false);
    expect(isUuidLike('deadbeef')).toBe(false);
    expect(isUuidLike('2abcaae0-1111-4111-8111-11111111111')).toBe(false);
  });
});
