import { describe, expect, it } from 'vitest';
import { normalizePlanFeatures } from '@/lib/billing/planFeatures';

describe('normalizePlanFeatures', () => {
  it('keeps string arrays', () => {
    expect(normalizePlanFeatures(['1 website', '5 GB SSD'])).toEqual(['1 website', '5 GB SSD']);
  });

  it('parses a JSON array string from hosting_plans.features', () => {
    expect(normalizePlanFeatures('["1 website catalog label","5 GB SSD catalog label"]')).toEqual([
      '1 website catalog label',
      '5 GB SSD catalog label',
    ]);
  });

  it('parses a double-encoded JSON string', () => {
    const inner = JSON.stringify(['1 website catalog label', '5 GB SSD catalog label']);
    expect(normalizePlanFeatures(JSON.stringify(inner))).toEqual([
      '1 website catalog label',
      '5 GB SSD catalog label',
    ]);
  });

  it('returns an empty list for objects so UI map() cannot throw', () => {
    expect(normalizePlanFeatures({ a: 1 })).toEqual([]);
  });
});
