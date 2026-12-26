import { describe, expect, it } from 'vitest';
import { ONE_CLICK_APPS, oneClickApp } from '@/lib/deploy/one-click';

describe('one-click catalog', () => {
  it('has install commands and no live-site claim', () => {
    expect(ONE_CLICK_APPS.slice(0, 4).map((app) => app.id)).toEqual(['wordpress', 'next', 'docker', 'lemp']);
    expect(ONE_CLICK_APPS.length).toBeGreaterThan(700);
    expect(oneClickApp('helper:debian')?.kind).toBe('helper');
    for (const app of ONE_CLICK_APPS.filter((item) => item.kind === 'guest')) {
      expect(app.command.length).toBeGreaterThan(10);
      expect(app.summary.toLowerCase()).not.toMatch(/live worldwide|300\+/);
    }
    expect(oneClickApp('missing')).toBeUndefined();
  });
});
