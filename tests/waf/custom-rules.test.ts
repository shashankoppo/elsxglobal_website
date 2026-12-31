import { describe, expect, it } from 'vitest';
import { inspectRequest } from '@/lib/waf/inspect';
import {
  customRulesFromMetadata,
  matchCustomRules,
  upsertCustomRule,
} from '@/lib/waf/customRules';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('waf custom rules', () => {
  it('matches stored field operators and keeps managed inspect intact', () => {
    const saved = upsertCustomRule([], {
      id: 'rule-1',
      name: 'block-admin',
      field: 'path',
      operator: 'starts_with',
      value: '/admin',
      enabled: true,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(matchCustomRules({ url: 'https://app.example.com/admin/users' }, saved.rules)?.name).toBe('block-admin');
    expect(
      inspectRequest({
        url: 'https://app.example.com/admin',
        mode: 'block',
        customRules: saved.rules,
      }),
    ).toEqual({ action: 'block', rule: 'block-admin' });
    expect(inspectRequest({ url: 'https://app.example.com/', mode: 'block', customRules: saved.rules }).action).toBe('allow');
    expect(inspectRequest({ url: 'https://app.example.com/login?q=1%3D1', mode: 'detect', body: "or '1'='1'" }).action).toBe(
      'detect',
    );
    expect(customRulesFromMetadata({ customRules: saved.rules })).toHaveLength(1);
  });

  it('exposes custom, managed, and tools leaves on the WAF desk', () => {
    const service = catalogServiceById('waf');
    expect(service).toBeTruthy();
    expect(leavesForService(service!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'rules',
      'custom-rules',
      'managed',
      'tools',
      'events',
      'settings',
    ]);
    const source = readFileSync(resolve(process.cwd(), 'components/portal/leaves/WafLeaves.tsx'), 'utf8');
    expect(source).toMatch(/leaf === 'custom-rules'/);
    expect(source).toMatch(/Save custom rule/);
    expect(source).toMatch(/leaf === 'managed'/);
    expect(source).toMatch(/leaf === 'tools'/);
  });
});
