import { describe, expect, it } from 'vitest';
import { bucketCountsByDay, bucketSumsByDay } from '@/lib/portal/desk-series';
import { connectorHasCheckedIn, connectorOs } from '@/lib/portal/connector-inventory';
import { mergeEmailSends, publicEmailSend } from '@/lib/portal/email-sends';
import { recentEventActor, recentEventHref } from '@/lib/portal/recent-links';

describe('portal desk completeness helpers', () => {
  it('does not invent chart points from an empty series', () => {
    expect(bucketCountsByDay([])).toEqual([]);
    expect(bucketSumsByDay([])).toEqual([]);
    expect(bucketCountsByDay([{ created_at: null }])).toEqual([]);
  });

  it('buckets only days that have real rows', () => {
    expect(
      bucketCountsByDay([
        { created_at: '2026-12-29T10:00:00.000Z' },
        { created_at: '2026-12-29T18:00:00.000Z' },
        { created_at: '2026-12-30T01:00:00.000Z' },
      ]),
    ).toEqual([
      { t: '2026-12-29', value: 2 },
      { t: '2026-12-30', value: 1 },
    ]);
  });

  it('treats a named tunnel without check-in as not a connector', () => {
    expect(connectorHasCheckedIn({ id: 't1', connector: {} })).toBe(false);
    expect(connectorHasCheckedIn({ id: 't2', lastSeenAt: '2026-12-30T00:00:00.000Z' })).toBe(true);
    expect(connectorOs({ id: 't3', connector: { platform: 'linux' } })).toBe('linux');
  });

  it('does not leak mail bodies from send projections', () => {
    const row = publicEmailSend(
      {
        id: 'm1',
        recipient: 'a@example.com',
        subject: 'Invoice',
        html: '<p>secret-body</p>',
        body: 'secret-body',
        status: 'sent',
        created_at: '2026-12-30T00:00:00.000Z',
      },
      'outbox',
    );
    expect(JSON.stringify(row)).not.toContain('secret-body');
    expect(mergeEmailSends([row], [])).toHaveLength(1);
  });

  it('deep-links recent catalog and desk events', () => {
    expect(recentEventHref({ kind: 'logs' })).toBe('/portal/desk/logs');
    expect(recentEventHref({ channel: 'desk.connectors' })).toBe('/portal/connectors');
    expect(recentEventActor({ actor_user_id: '1234567890abcdef' })).toBe('12345678…');
  });
});
