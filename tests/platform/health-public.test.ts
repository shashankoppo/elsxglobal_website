import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { payloadLeaksInternal, publicHealthBody, sanitizePublicDetail } from '@/lib/health/public';
import { resolveMonitorBase } from '@/lib/health/ecosystem';
import { filterStatusComponents, groupStatusComponents, summarizeStatus } from '@/lib/health/status-view';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('public health redaction', () => {
  it('keeps public health to status and optional module', () => {
    expect(publicHealthBody('healthy')).toEqual({ status: 'healthy' });
    expect(publicHealthBody('degraded', 'cdn')).toEqual({ status: 'degraded', module: 'cdn' });
    expect(JSON.stringify(publicHealthBody('healthy'))).not.toMatch(/api-gw|supabase-db|latencyMs|uptime/);
  });

  it('redacts internal hostnames and raw database errors', () => {
    expect(sanitizePublicDetail('connected')).toBe('connected');
    expect(sanitizePublicDetail('connect ECONNREFUSED api-gw:8000')).toBe('probe unread');
    expect(sanitizePublicDetail('column "foo" of relation "bar"')).toBe('probe unread');
    expect(payloadLeaksInternal({ detail: 'supabase-db:5432 down' })).toBe(true);
    expect(payloadLeaksInternal({ detail: 'connect 127.0.0.1:3000' })).toBe(true);
    expect(payloadLeaksInternal({ status: 'healthy' })).toBe(false);
  });
});

describe('local monitor base', () => {
  it('hairpins loopback on the local harness and never the production host', () => {
    const prevMonitor = process.env.MONITOR_BASE_URL;
    const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
    try {
      delete process.env.MONITOR_BASE_URL;
      process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
      expect(resolveMonitorBase()).toBe('http://127.0.0.1:3000');
      process.env.NEXT_PUBLIC_SITE_URL = 'https://www.elsxglobal.com';
      expect(process.env.NODE_ENV).not.toBe('production');
      expect(resolveMonitorBase()).toMatch(/^http:\/\/127\.0\.0\.1:/);
      expect(resolveMonitorBase()).not.toMatch(/elsxglobal\.com/);
    } finally {
      if (prevMonitor === undefined) delete process.env.MONITOR_BASE_URL;
      else process.env.MONITOR_BASE_URL = prevMonitor;
      if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = prevSite;
    }
  });
});

describe('status board grouping', () => {
  const rows = [
    { id: 'app-health', name: 'Application Health', status: 'operational' as const, latencyMs: 12, detail: 'healthy', live: true, group: 'control-plane' },
    { id: 'portal', name: 'Portal sign-in', status: 'outage' as const, latencyMs: null, detail: 'no response', live: true, group: 'basics' },
  ];

  it('summarizes, filters, and groups live rows without inventing uptime', () => {
    expect(summarizeStatus(rows)).toEqual({ total: 2, operational: 1, degraded: 0, outage: 1, unknown: 0 });
    expect(filterStatusComponents(rows, 'portal', false)).toHaveLength(1);
    expect(filterStatusComponents(rows, '', true).map((row) => row.id)).toEqual(['portal']);
    expect(groupStatusComponents(rows).map((group) => group.id)).toEqual(['control-plane', 'basics']);
  });
});

describe('health and metrics UI completeness', () => {
  it('ships loading, empty, and error states on the status, observability, and worker metrics desks', () => {
    const status = read('app/(vaulthost)/vaulthost/status/status-client.tsx');
    const board = read('components/health/StatusBoard.tsx');
    const obs = read('app/(portal)/portal/hub/observability/observability-desk.tsx');
    const workers = read('components/portal/leaves/WorkersLeaves.tsx');
    const meters = read('lib/workers/meters.ts');
    expect(status).toMatch(/\/api\/health\/live\//);
    expect(status).toMatch(/\/api\/status\//);
    expect(board).toMatch(/No probe rows/);
    expect(board).toMatch(/Retry live probes/);
    expect(board).toMatch(/Loading live status probes/);
    expect(board).not.toMatch(/90-day uptime charts are published/);
    expect(obs).toMatch(/StatusBoard/);
    expect(obs).toMatch(/WorkerMetersPanel/);
    expect(obs).toMatch(/\/api\/health\/live\//);
    expect(workers).toMatch(/WorkerMetersPanel/);
    expect(workers).not.toMatch(/Request meters are not published/);
    expect(meters).toMatch(/cloud_worker_logs/);
    expect(read('app/api/health/route.ts')).toMatch(/payloadLeaksInternal/);
    expect(read('app/api/status/route.ts')).toMatch(/payloadLeaksInternal/);
  });
});
