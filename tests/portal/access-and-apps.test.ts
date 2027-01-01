import { describe, expect, it } from 'vitest';
import { APP_CATALOG, catalogApp } from '@/lib/deploy/app-catalog';
import { composeFile, installScript, parseInstallOptions, parseStatus, secretNames } from '@/lib/deploy/installer';
import { checkoutHelperSlug, publicOneClickApps } from '@/lib/deploy/one-click';
import { entitledAppIds } from '@/lib/portal/entitlements';
import { attachClient, attachOrigin, dropRelay, fromClient, fromOrigin, originOnline, receive } from '@/lib/tunnel/relay';
import { parseRoute } from '@/lib/tunnel/routes';
import { evaluateAccess, ipMatches, parseRules, policyProblem, type Policy } from '@/lib/zerotrust/policy';

const policy = (id: string, decision: Policy['decision'], rules: Record<string, unknown>): Policy => ({
  id,
  name: id,
  decision,
  rules: parseRules(rules),
});

describe('zero trust policies', () => {
  const ip = '203.0.113.7';

  it('denies by default and lets deny policies win', () => {
    const allow = policy('allow', 'allow', { domains: ['example.com'] });
    const deny = policy('deny', 'deny', { emails: ['eve@example.com'] });
    expect(evaluateAccess([], { email: 'a@example.com', ip }, []).allowed).toBe(false);
    expect(evaluateAccess([allow, deny], { email: 'a@example.com', ip }, []).allowed).toBe(true);
    expect(evaluateAccess([allow, deny], { email: 'eve@example.com', ip }, []).policyId).toBe('deny');
  });

  it('enforces MFA, IP ranges, and hours', () => {
    const p = policy('p', 'allow', { everyone: true, requireMfa: true, ips: ['203.0.113.0/24'], hours: { start: 9, end: 17 } });
    const now = new Date('2026-01-01T10:00:00Z');
    expect(evaluateAccess([p], { email: 'a@b.co', ip, mfa: true, now }, []).allowed).toBe(true);
    expect(evaluateAccess([p], { email: 'a@b.co', ip, mfa: false, now }, []).allowed).toBe(false);
    expect(evaluateAccess([p], { email: 'a@b.co', ip: '198.51.100.1', mfa: true, now }, []).allowed).toBe(false);
    expect(evaluateAccess([p], { email: 'a@b.co', ip, mfa: true, now: new Date('2026-01-01T18:00:00Z') }, []).allowed).toBe(false);
    expect(ipMatches('::ffff:10.0.0.5', ['10.0.0.0/8'])).toBe(true);
  });

  it('requires a scope for bypass and service policies', () => {
    expect(policyProblem('bypass', parseRules({}))).toBeTruthy();
    expect(policyProblem('service', parseRules({}))).toBeTruthy();
    expect(evaluateAccess([policy('b', 'bypass', { ips: [ip] })], { ip }, []).allowed).toBe(true);
  });

  it('includes tunnels with server plans', () => {
    expect(entitledAppIds({ planIds: ['vps-standard'] }).has('tunnel')).toBe(true);
    expect(entitledAppIds({ planIds: [] }).has('tunnel')).toBe(false);
  });
});

describe('tunnel relay', () => {
  it('carries frames between a client and the origin', async () => {
    attachOrigin('t', 'origin-peer-000001');
    attachClient('t', 'client-peer-000001');
    expect(originOnline('t')).toBe(true);
    fromClient('t', 'client-peer-000001', [{ t: 'open', s: 'stream01', r: 'default' }, { t: 'data', s: 'stream01', d: 'aGk=' }], new Set(['default']));
    expect((await receive('t', 'origin', 'origin-peer-000001', 10))?.map((f) => f.t)).toEqual(['open', 'data']);
    fromOrigin('t', 'origin-peer-000001', [{ t: 'data', s: 'stream01', d: 'b2s=' }]);
    expect(await receive('t', 'client', 'client-peer-000001', 10)).toEqual([{ t: 'data', s: 'stream01', d: 'b2s=' }]);
    fromClient('t', 'client-peer-000001', [{ t: 'open', s: 'stream02', r: 'unknown' }], new Set(['default']));
    expect(await receive('t', 'client', 'client-peer-000001', 10)).toEqual([{ t: 'close', s: 'stream02' }]);
    dropRelay('t');
    expect(originOnline('t')).toBe(false);
  });

  it('validates routes', () => {
    expect(parseRoute({ name: 'ssh', host: '127.0.0.1', port: 22 })).toEqual({ name: 'ssh', host: '127.0.0.1', port: 22 });
    expect(parseRoute({ name: 'ssh', port: 22 })).toEqual({ name: 'ssh', host: '127.0.0.1', port: 22 });
    expect(parseRoute({ name: 'default', host: '127.0.0.1', port: 22 })).toBeNull();
    expect(parseRoute({ name: 'x', host: 'a b', port: 22 })).toBeNull();
    expect(parseRoute({ name: 'ssh', host: 'example.com', port: 22 })).toBeNull();
  });
});

describe('one-click installer', () => {
  it('builds a complete stack for every catalog app', () => {
    expect(new Set(APP_CATALOG.map((a) => a.id)).size).toBe(APP_CATALOG.length);
    expect(publicOneClickApps()).toHaveLength(APP_CATALOG.length);
    for (const app of APP_CATALOG) {
      const parsed = parseInstallOptions(app, {}, '203.0.113.10');
      if (!parsed.ok) throw new Error(parsed.error);
      expect(installScript(app, parsed.options)).toContain('==> Done');
      if (app.native) continue;
      const known = new Set([...secretNames(app), 'APP_URL', 'APP_HOST']);
      for (const m of composeFile(app, parsed.options).matchAll(/\$\{([A-Z0-9_]+)\}/g)) expect(known.has(m[1])).toBe(true);
    }
  });

  it('rejects unsafe options and keeps guest apps off the hypervisor path', () => {
    const wp = catalogApp('wordpress')!;
    expect(parseInstallOptions(wp, { domain: 'a.com; rm -rf /' }, 'h').ok).toBe(false);
    expect(parseInstallOptions(wp, { port: 22 }, 'h').ok).toBe(false);
    expect(checkoutHelperSlug('wordpress')).toBe('');
    expect(checkoutHelperSlug('docker')).toBe('');
  });

  it('reads job status', () => {
    expect(parseStatus('VH_RUNNING\nVH_LOG\npulling').state).toBe('installing');
    expect(parseStatus('VH_CODE=0\nVH_UP=2\nVH_LOG\ndone').state).toBe('installed');
    expect(parseStatus('VH_CODE=0\nVH_UP=0\nVH_LOG\n').state).toBe('stopped');
    expect(parseStatus('VH_CODE=1\nVH_LOG\nboom')).toMatchObject({ state: 'failed', log: 'boom' });
  });
});
