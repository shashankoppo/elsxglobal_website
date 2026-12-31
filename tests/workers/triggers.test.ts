import { describe, expect, it } from 'vitest';
import {
  cronMatches,
  implicitHttpTrigger,
  mapTriggerRow,
  nextCronFire,
  sanitizeCronExpression,
  sanitizeTriggerName,
  sanitizeTriggerType,
  triggerScheduleCopy,
} from '@/lib/workers/triggers';

describe('worker triggers desk', () => {
  it('accepts cron, queue, and HTTP trigger types and rejects unsafe names', () => {
    expect(sanitizeTriggerType('schedule')).toBe('cron');
    expect(sanitizeTriggerType('HTTP')).toBe('http');
    expect(sanitizeTriggerType('queue')).toBe('queue');
    expect(sanitizeTriggerType('email')).toBeNull();
    expect(sanitizeTriggerName('hourly', 'cron')).toBe('hourly');
    expect(sanitizeTriggerName('../etc', 'cron')).toBeNull();
    expect(sanitizeCronExpression('0 * * * *')).toBe('0 * * * *');
    expect(sanitizeCronExpression('every hour')).toBeNull();
  });

  it('matches UTC cron fields and computes the next due minute', () => {
    const at = new Date(Date.UTC(2026, 11, 31, 10, 15, 0));
    expect(cronMatches('* * * * *', at)).toBe(true);
    expect(cronMatches('0 * * * *', at)).toBe(false);
    expect(cronMatches('15 10 * * *', at)).toBe(true);
    const next = nextCronFire('0 * * * *', at);
    expect(next?.toISOString()).toBe('2026-12-31T11:00:00.000Z');
  });

  it('maps last fire and disabled state without inventing isolate success', () => {
    const mapped = mapTriggerRow({
      id: '11111111-1111-4111-8111-111111111111',
      worker_id: '22222222-2222-4222-8222-222222222222',
      trigger_type: 'cron',
      trigger_name: 'every-minute',
      schedule_or_resource: '* * * * *',
      enabled: false,
      last_fired_at: '2026-12-31T10:11:36.000Z',
      last_status_code: 200,
      created_at: '2026-12-31T10:10:00.000Z',
    });
    expect(mapped.enabled).toBe(false);
    expect(mapped.status).toBe('disabled');
    expect(mapped.lastFiredAt).toBe('2026-12-31T10:11:36.000Z');
    expect(mapped.nextDueAt).toBeNull();
    expect(mapped.statusLabel).toMatch(/disabled/i);

    const http = implicitHttpTrigger('22222222-2222-4222-8222-222222222222', 'office-api');
    expect(http.implicit).toBe(true);
    expect(http.scheduleOrResource).toBe('/w/office-api/');
    expect(triggerScheduleCopy().detail).toMatch(/\/w\/<name>\//);
    expect(triggerScheduleCopy().detail).toMatch(/not a global isolate fleet/);
  });
});
