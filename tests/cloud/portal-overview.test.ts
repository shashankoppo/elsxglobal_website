import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OVERVIEW_FORBIDDEN_CLAIMS,
  PORTAL_CLOUD_DESKS,
  PORTAL_USAGE_API,
  PORTAL_USAGE_PATH,
  overviewCopyBlob,
  snapshotFromDeskPayload,
  snapshotFromUsagePayload,
} from '@/lib/cloud/portal-overview';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('portal cloud overview honesty', () => {
  it('lists the thirteen shipped desks plus the usage explorer', () => {
    expect(PORTAL_CLOUD_DESKS).toHaveLength(13);
    expect(PORTAL_CLOUD_DESKS.map((desk) => desk.href)).toEqual([
      '/portal/cloud/storage',
      '/portal/cloud/database',
      '/portal/cloud/dns',
      '/portal/cloud/kv',
      '/portal/cloud/workers',
      '/portal/cloud/pages',
      '/portal/cloud/queues',
      '/portal/cloud/tunnels',
      '/portal/cloud/containers',
      '/portal/cloud/cdn',
      '/portal/cloud/waf',
      '/portal/cloud/onion',
      '/portal/cloud/ai',
    ]);
    expect(PORTAL_USAGE_PATH).toBe('/portal/usage');
    expect(PORTAL_USAGE_API).toMatch(/\/api\/portal\/usage\/explorer/);
  });

  it('does not overstate hyperscaler runtimes on catalog copy', () => {
    const blob = overviewCopyBlob();
    for (const pattern of OVERVIEW_FORBIDDEN_CLAIMS) {
      expect(blob, `catalog still matches ${pattern}`).not.toMatch(pattern);
    }
    expect(blob).toMatch(/platform file store/i);
    expect(blob).toMatch(/not edge KV/i);
    expect(blob).toMatch(/hashed token/i);
    expect(blob).toMatch(/query runner stays unattached/i);
    expect(blob).toMatch(/Staff-fulfilled onion hosting requests/i);
    expect(blob).toMatch(/Live Tor reachability is not probed/i);
  });

  it('keeps the overview page aligned with shipped inventory desks', () => {
    const page = read('app/(portal)/portal/cloud/page.tsx');
    const catalog = read('lib/cloud/portal-overview.ts');
    expect(page).toMatch(/PORTAL_CLOUD_DESKS/);
    expect(page).toMatch(/CLOUD_DESK_APP_IDS/);
    expect(page).toMatch(/snapshotFromDeskPayload/);
    expect(page).toMatch(/PORTAL_USAGE_PATH/);
    expect(page).toMatch(/CONTACT/);
    expect(page).not.toMatch(/Serverless V8 isolates at the edge/);
    expect(page).not.toMatch(/S3-compatible object storage/);
    expect(page).not.toMatch(/Zero-trust ingress without public IPs/);
    expect(catalog).not.toMatch(/createServiceClient/);
    for (const desk of PORTAL_CLOUD_DESKS) {
      expect(catalog).toContain(desk.href);
      expect(catalog).toContain(desk.api);
    }
  });

  it('does not treat a failed desk read as zero inventory', () => {
    const storage = PORTAL_CLOUD_DESKS[0];
    const failed = snapshotFromDeskPayload(storage, { error: 'Storage could not be loaded.' }, false);
    expect(failed.status).toBe('error');
    if (failed.status === 'error') expect(failed.error).toMatch(/Storage could not be loaded/);

    const missing = snapshotFromDeskPayload(storage, { data: { stats: { totalBuckets: 0 } } }, true);
    expect(missing.status).toBe('error');

    const empty = snapshotFromDeskPayload(
      storage,
      {
        data: {
          buckets: [],
          adapterTitle: 'Platform file store',
          adapterDetail: 'Object bytes are stored on this deployment’s file store.',
          stats: { totalObjects: 0, totalSizeLabel: '0 B' },
        },
      },
      true,
    );
    expect(empty.status).toBe('ok');
    if (empty.status === 'ok') {
      expect(empty.count).toBe(0);
      expect(empty.extra).toMatch(/0 objects/);
      expect(empty.runtimeTitle).toBe('Platform file store');
    }
  });

  it('reads DNS zones, AI keys, and usage rows from stored payloads only', () => {
    const dns = PORTAL_CLOUD_DESKS.find((desk) => desk.id === 'dns')!;
    const dnsSnap = snapshotFromDeskPayload(
      dns,
      {
        data: {
          zones: [{ id: 'z1', recordCount: 3 }, { id: 'z2', recordCount: 1 }],
          records: [{ id: 'r1' }],
          backend: { title: 'VaultDNS is not configured', detail: 'Records stay in this account inventory.' },
        },
      },
      true,
    );
    expect(dnsSnap.status).toBe('ok');
    if (dnsSnap.status === 'ok') {
      expect(dnsSnap.count).toBe(2);
      expect(dnsSnap.extra).toBe('4 stored records');
      expect(dnsSnap.runtimeTitle).toMatch(/not configured/i);
    }

    const ai = PORTAL_CLOUD_DESKS.find((desk) => desk.id === 'ai')!;
    const aiFailedKeys = snapshotFromDeskPayload(
      ai,
      { data: { keys: [], keysError: 'Gateway keys could not be read.' } },
      true,
    );
    expect(aiFailedKeys.status).toBe('error');

    const usage = snapshotFromUsagePayload(
      {
        data: {
          record_count: 2,
          total_paise: 14800,
          uninvoiced_paise: 14800,
          truncated: false,
        },
      },
      true,
    );
    expect(usage.status).toBe('ok');
    if (usage.status === 'ok') {
      expect(usage.recordCount).toBe(2);
      expect(usage.totalPaise).toBe(14800);
      expect(usage.meteredLabels).toEqual(['Object storage', 'Tunnels', 'AI tokens']);
      expect(usage.unmeteredLabels).toContain('Workers');
    }

    const missingUsage = snapshotFromUsagePayload({ data: { records: [] } }, true);
    expect(missingUsage.status).toBe('error');
  });
});
