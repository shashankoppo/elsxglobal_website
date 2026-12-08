import { describe, expect, it } from 'vitest';
import { ONE_CLICK_APPS, oneClickApp } from '@/lib/deploy/one-click';

describe('one-click catalog', () => {
  it('has install commands and no live-site claim', () => {
    expect(ONE_CLICK_APPS.map((app) => app.id)).toEqual(['wordpress', 'next', 'docker', 'lemp']);
    for (const app of ONE_CLICK_APPS) {
      expect(app.command.length).toBeGreaterThan(10);
      expect(app.summary.toLowerCase()).not.toMatch(/live worldwide|300\+/);
    }
    expect(oneClickApp('missing')).toBeUndefined();
  });
});
