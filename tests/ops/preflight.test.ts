import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  REQUIRED_PREFLIGHT_ENV,
  SECRET_ENV_NAMES,
  checkHostCron,
  checkRequiredEnv,
  checkSmtp,
  detectMode,
  redactSecrets,
  runPreflight,
  summarizeNodeFlipReadiness,
} from '../../scripts/lib/ops-preflight-core.mjs';

const ROOT = path.resolve(__dirname, '../..');

describe('ops-preflight mode detection', () => {
  it('PREFLIGHT_MODE env override wins over heuristics', () => {
    const r = detectMode({
      env: {
        PREFLIGHT_MODE: 'host',
        KUBERNETES_SERVICE_HOST: '10.0.0.1',
      },
      existsSync: () => true,
    });
    expect(r.mode).toBe('host');
    expect(r.source).toBe('env:PREFLIGHT_MODE');
  });

  it('PREFLIGHT_MODE=container wins', () => {
    const r = detectMode({
      env: { PREFLIGHT_MODE: 'container' },
      existsSync: () => false,
    });
    expect(r.mode).toBe('container');
    expect(r.source).toBe('env:PREFLIGHT_MODE');
  });

  it('detects KUBERNETES_SERVICE_HOST', () => {
    const r = detectMode({
      env: { KUBERNETES_SERVICE_HOST: '10.96.0.1' },
      existsSync: () => false,
    });
    expect(r.mode).toBe('container');
    expect(r.source).toBe('env:KUBERNETES_SERVICE_HOST');
  });

  it('detects /.dockerenv via injected fs', () => {
    const r = detectMode({
      env: {},
      existsSync: (p: string) => p === '/.dockerenv',
    });
    expect(r.mode).toBe('container');
    expect(r.source).toBe('fs:/.dockerenv');
  });

  it('detects /run/.containerenv via injected fs', () => {
    const r = detectMode({
      env: {},
      existsSync: (p: string) => p === '/run/.containerenv',
    });
    expect(r.mode).toBe('container');
    expect(r.source).toBe('fs:/run/.containerenv');
  });

  it('detects container markers in /proc/self/mountinfo', () => {
    const r = detectMode({
      env: {},
      existsSync: (p: string) => p === '/proc/self/mountinfo',
      readFileSync: () =>
        '123 1 0:20 / / rw - overlay overlay rw,lowerdir=/var/lib/docker/overlay2/abc\n',
    });
    expect(r.mode).toBe('container');
    expect(r.source).toBe('fs:/proc/self/mountinfo');
  });

  it('falls back to host with unknown note when heuristics miss', () => {
    const r = detectMode({
      env: {},
      existsSync: () => false,
    });
    expect(r.mode).toBe('host');
    expect(r.note).toMatch(/mode: unknown/);
  });
});

describe('ops-preflight secret redaction', () => {
  it('never echoes a fake secret value in redacted output', () => {
    const fake = 'super-secret-value-XYZ-999';
    const env = {
      POSTGRES_PASSWORD: fake,
      JWT_SECRET: 'another-secret-abc',
      DATABASE_URL: 'postgresql://postgres:dbpass@localhost:5432/postgres',
    };
    const raw = `password=${fake} jwt=another-secret-abc url=${env.DATABASE_URL}`;
    const out = redactSecrets(raw, env);
    expect(out).not.toContain(fake);
    expect(out).not.toContain('another-secret-abc');
    expect(out).not.toContain('dbpass');
    expect(out).toContain('[REDACTED]');
  });

  it('runPreflight log lines never contain injected secret', async () => {
    const fake = 'LEAK_ME_PREFLIGHT_SECRET_42';
    const lines: string[] = [];
    await runPreflight({
      env: {
        PREFLIGHT_MODE: 'container',
        POSTGRES_PASSWORD: fake,
        JWT_SECRET: 'x'.repeat(40),
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
        SUPABASE_SERVICE_ROLE_KEY: 'svc',
        NEXT_PUBLIC_SUPABASE_URL: 'http://localhost',
        NEXT_PUBLIC_SITE_URL: 'http://localhost',
        ADMIN_SECRET: 'admin-secret',
      },
      modeDeps: { env: { PREFLIGHT_MODE: 'container' }, existsSync: () => false },
      cronDeps: { readCrontab: () => null },
      smtpDeps: { connect: async () => undefined },
      log: (line: string) => lines.push(line),
    });
    const joined = lines.join('\n');
    expect(joined).not.toContain(fake);
    expect(joined).toMatch(/POSTGRES_PASSWORD/);
  });
});

describe('ops-preflight SKIP vs FAIL semantics', () => {
  it('SMTP SKIP when not configured; FAIL when configured but unreachable', async () => {
    const skip = await checkSmtp({});
    expect(skip.status).toBe('SKIP');

    const fail = await checkSmtp(
      { SMTP_HOST: '127.0.0.1', SMTP_PORT: '1' },
      {
        connect: async () => {
          throw new Error('ECONNREFUSED');
        },
      }
    );
    expect(fail.status).toBe('FAIL');
    expect(fail.detail).toMatch(/unreachable/);

    const pass = await checkSmtp(
      { SMTP_HOST: 'smtp.example.com', SMTP_PORT: '587' },
      { connect: async () => undefined }
    );
    expect(pass.status).toBe('PASS');
  });

  it('host-cron SKIP in container mode; FAIL on host when crontab empty', () => {
    const skip = checkHostCron('container', { readCrontab: () => 'backup.sh' });
    expect(skip.status).toBe('SKIP');
    expect(skip.detail).toMatch(/container mode/i);

    const fail = checkHostCron('host', { readCrontab: () => '' });
    expect(fail.status).toBe('FAIL');

    const pass = checkHostCron('host', {
      readCrontab: () =>
        [
          'backup.sh',
          'health-monitor.sh',
          'meter-collect.mjs',
          'notification-collect.mjs',
          'usage-invoice.mjs',
        ].join('\n'),
    });
    expect(pass.status).toBe('PASS');
  });

  it('missing required env is FAIL; present is PASS', () => {
    const fails = checkRequiredEnv({});
    expect(fails.every((c) => c.status === 'FAIL')).toBe(true);

    const env: Record<string, string> = {};
    for (const name of REQUIRED_PREFLIGHT_ENV) env[name] = 'set';
    const passes = checkRequiredEnv(env);
    expect(passes.every((c) => c.status === 'PASS')).toBe(true);
  });

  it('DB-dependent checks SKIP when no DATABASE_URL (full run)', async () => {
    const report = await runPreflight({
      env: {
        PREFLIGHT_MODE: 'container',
        // no DATABASE_URL
      },
      modeDeps: { env: { PREFLIGHT_MODE: 'container' }, existsSync: () => false },
      cronDeps: { readCrontab: () => null },
      log: () => undefined,
    });
    const byId = Object.fromEntries(report.checks.map((c) => [c.id, c]));
    expect(byId.migrations.status).toBe('SKIP');
    expect(byId.orchestration_jobs.status).toBe('SKIP');
    expect(byId['infrastructure_nodes.status'].status).toBe('SKIP');
    // Missing required env → FAIL exit, but SKIPs are not FAILs
    expect(byId.migrations.detail).toMatch(/no DATABASE_URL/i);
  });
});

describe('ops-preflight node-status flip readiness', () => {
  it('manual mode: flag on changes nothing', () => {
    const r = summarizeNodeFlipReadiness({
      fulfillmentMode: 'manual',
      flagOn: true,
      statusCounts: { online: 3, active: 0 },
    });
    expect(r.status).toBe('PASS');
    expect(r.detail).toMatch(/will NOT select/);
    expect(r.detail).toMatch(/changes nothing until FULFILLMENT_MODE=auto/);
  });

  it('auto + flag off + online-only: would NOT select today', () => {
    const r = summarizeNodeFlipReadiness({
      fulfillmentMode: 'auto',
      flagOn: false,
      statusCounts: { online: 2, active: 0 },
    });
    expect(r.detail).toMatch(/would NOT select/);
    expect(r.detail).toMatch(/Turning flag ON would make auto-fulfillment reachable/);
  });

  it('auto + flag off + active: would select today', () => {
    const r = summarizeNodeFlipReadiness({
      fulfillmentMode: 'auto',
      flagOn: false,
      statusCounts: { active: 1 },
    });
    expect(r.detail).toMatch(/would select a node today/);
  });
});

describe('ops-preflight REQUIRED_PREFLIGHT_ENV sync', () => {
  it(
    'every required env name appears as process.env.<NAME> in server code',
    () => {
      const roots = [
        path.join(ROOT, 'app'),
        path.join(ROOT, 'lib'),
        path.join(ROOT, 'scripts'),
        path.join(ROOT, 'middleware.ts'),
      ];

      const files: string[] = [];
      function walk(p: string) {
        if (!fs.existsSync(p)) return;
        const st = fs.statSync(p);
        if (st.isFile()) {
          if (/\.(ts|tsx|js|mjs|cjs)$/.test(p)) files.push(p);
          return;
        }
        for (const ent of fs.readdirSync(p)) {
          if (ent === 'node_modules' || ent === '.next') continue;
          walk(path.join(p, ent));
        }
      }
      for (const r of roots) walk(r);

      const corpus = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

      for (const name of REQUIRED_PREFLIGHT_ENV) {
        const re = new RegExp(`process\\.env\\.${name}\\b`);
        expect(corpus, `${name} must appear as process.env.${name} in server code`).toMatch(re);
      }
    },
    60_000
  );

  it('SECRET_ENV_NAMES is a non-empty allowlist for redaction', () => {
    expect(SECRET_ENV_NAMES.length).toBeGreaterThan(5);
    expect(SECRET_ENV_NAMES).toContain('POSTGRES_PASSWORD');
    expect(SECRET_ENV_NAMES).toContain('RAZORPAY_KEY_SECRET');
  });
});
