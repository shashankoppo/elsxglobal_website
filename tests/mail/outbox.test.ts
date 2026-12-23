import { describe, expect, it } from 'vitest';
import { backoffMs, nextAttemptIso } from '@/lib/mail/outbox';

describe('mail outbox retry schedule', () => {
  it('backs off from one minute toward a day', () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(2)).toBe(5 * 60_000);
    expect(backoffMs(8)).toBe(24 * 60 * 60_000);
  });

  it('schedules the next attempt in the future', () => {
    const now = Date.parse('2026-12-23T12:00:00.000Z');
    expect(nextAttemptIso(1, now)).toBe('2026-12-23T12:01:00.000Z');
  });
});
