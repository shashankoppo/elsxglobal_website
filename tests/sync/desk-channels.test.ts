import { describe, expect, it } from 'vitest';
import { CATALOG_SERVICES } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { channelForKind } from '@/lib/catalog/runtime';
import { allDeskComms } from '@/lib/portal/desk-comms';
import { channelForPath, deskIdForPath, pathMatchesChannel } from '@/lib/sync/channels';

describe('per-desk live sync channels', () => {
  it('gives every catalog desk a unique desk.<id> primary channel', () => {
    const plans = allDeskComms();
    expect(plans).toHaveLength(100);
    const primaries = plans.map((plan) => plan.subscribe[0]);
    expect(new Set(primaries).size).toBe(100);
    for (const plan of plans) {
      expect(plan.subscribe[0]).toBe(`desk.${plan.id}`);
    }
  });

  it('resolves catalog hrefs, leaf hrefs, and /portal/desk/<id> to the desk channel', () => {
    for (const service of CATALOG_SERVICES) {
      expect(channelForPath(service.href)).toBe(`desk.${service.id}`);
      expect(channelForPath(`/portal/desk/${service.id}`)).toBe(`desk.${service.id}`);
      for (const leaf of leavesForService(service)) {
        expect(channelForPath(leaf.href)).toBe(`desk.${service.id}`);
      }
    }
    expect(channelForPath('/portal/dashboard')).toBe('desk.overview');
    expect(channelForPath('/portal/email')).toBe('desk.email-routing');
    expect(channelForPath('/portal/cloud/tunnels')).toBe('desk.tunnels');
    expect(channelForPath('/portal/profile')).toBe('desk.profile');
    expect(channelForPath('/portal/account/api-tokens')).toBe('desk.api-tokens');
    expect(channelForPath('/portal/profile/api-tokens')).toBe('desk.api-tokens');
    expect(channelForPath('/portal/email-service')).toBe('desk.email-service');
    expect(channelForPath('/portal/connectors')).toBe('desk.connectors');
    expect(channelForPath('/portal/recent')).toBe('desk.recent');
    expect(channelForPath('/portal/hub/observability')).toBe('desk.obs-overview');
    expect(channelForPath('/portal/account/audit-log')).toBe('desk.audit-log');
    expect(channelForPath('/portal/account/preferences')).toBe('desk.preferences');
    expect(channelForPath('/portal/domains/zone/dns')).toBe('desk.dns');
    expect(channelForPath('/portal/domains/zone/caching')).toBe('desk.cache');
    expect(deskIdForPath('/portal/cloud/workers/metrics')).toBe('workers');
  });

  it('maps catalog kinds to desk.<kind> without substring routing', () => {
    expect(channelForKind('waiting-room')).toBe('desk.waiting-room');
    expect(channelForKind('d1')).toBe('desk.d1');
    expect(channelForKind('workers-ai')).toBe('desk.workers-ai');
  });

  it('matches desk channels, prefixes, and runtime aliases', () => {
    expect(pathMatchesChannel('/portal/cloud/workers', 'desk.workers')).toBe(true);
    expect(pathMatchesChannel('/portal/cloud/workers', 'desk.workers.create')).toBe(true);
    expect(pathMatchesChannel('/portal/cloud/workers', 'runtime.workers')).toBe(true);
    expect(pathMatchesChannel('/portal/cloud/cdn', 'runtime.cdn')).toBe(true);
    expect(pathMatchesChannel('/portal/cloud/storage', 'runtime.storage')).toBe(true);
    expect(pathMatchesChannel('/portal/desk/waiting-room', 'desk.waiting-room')).toBe(true);
    expect(pathMatchesChannel('/portal/desk/waiting-room', 'cloud.ai')).toBe(false);
  });
});
