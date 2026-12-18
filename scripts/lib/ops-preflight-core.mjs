/**
 * Ops preflight — pure/core logic (importable by tests and the CLI).
 * Never prints secret VALUES — names and presence only.
 */

import { execSync } from 'child_process';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

/** Critical env vars that must be present for a trustworthy runtime. */
export const REQUIRED_PREFLIGHT_ENV = Object.freeze([
  'POSTGRES_PASSWORD',
  'JWT_SECRET',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SITE_URL',
  'ADMIN_SECRET',
]);

/** Env var NAMES whose VALUES must never appear in preflight output. */
export const SECRET_ENV_NAMES = Object.freeze([
  'POSTGRES_PASSWORD',
  'JWT_SECRET',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ADMIN_SECRET',
  'ADMIN_SETUP_SECRET',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'STRIPE_SECRET_KEY',
  'SMTP_PASS',
  'PG_META_CRYPTO_KEY',
  'AUDIT_SIGNING_KEY',
  'DATABASE_URL',
  'SUPABASE_DB_URL',
  'POSTGRES_URL',
]);

/** Cron markers installed by scripts/cron-setup.sh (host-only check). */
export const CRON_MARKERS = Object.freeze([
  'backup.sh',
  'health-monitor.sh',
  'meter-collect.mjs',
  'notification-collect.mjs',
  'usage-invoice.mjs',
]);

/**
 * @typedef {'container'|'host'|'unknown'} PreflightMode
 * @typedef {'PASS'|'FAIL'|'SKIP'} CheckStatus
 * @typedef {{ id: string, status: CheckStatus, detail: string }} CheckResult
 */

/**
 * Detect runtime mode.
 * Order: (1) PREFLIGHT_MODE env override → (2) heuristics → (3) host+unknown note.
 *
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   existsSync?: (p: string) => boolean,
 *   readFileSync?: (p: string, enc?: string) => string,
 * }} [deps]
 * @returns {{ mode: PreflightMode, source: string, note?: string }}
 */
export function detectMode(deps = {}) {
  const env = deps.env || process.env;
  const existsSync = deps.existsSync || fs.existsSync;
  const readFileSync = deps.readFileSync || ((p, enc) => fs.readFileSync(p, enc));

  const override = String(env.PREFLIGHT_MODE || '').trim().toLowerCase();
  if (override === 'container' || override === 'host') {
    return { mode: override, source: 'env:PREFLIGHT_MODE' };
  }

  if (env.KUBERNETES_SERVICE_HOST) {
    return { mode: 'container', source: 'env:KUBERNETES_SERVICE_HOST' };
  }

  if (existsSync('/.dockerenv')) {
    return { mode: 'container', source: 'fs:/.dockerenv' };
  }

  if (existsSync('/run/.containerenv')) {
    return { mode: 'container', source: 'fs:/run/.containerenv' };
  }

  try {
    if (existsSync('/proc/self/mountinfo')) {
      const mountinfo = readFileSync('/proc/self/mountinfo', 'utf8');
      if (
        /overlay|fuse-overlayfs|containerd|podman|docker/i.test(mountinfo) &&
        /\/(docker|containerd|containers|podman)\//i.test(mountinfo)
      ) {
        return { mode: 'container', source: 'fs:/proc/self/mountinfo' };
      }
    }
  } catch {
    // ignore unreadable mountinfo
  }

  return {
    mode: 'host',
    source: 'default',
    note: 'mode: unknown (heuristics inconclusive; treating as host)',
  };
}

/**
 * Redact any secret values from a string. Names are kept; values become [REDACTED].
 * @param {string} text
 * @param {Record<string, string | undefined>} [env]
 */
export function redactSecrets(text, env = process.env) {
  let out = String(text ?? '');
  for (const name of SECRET_ENV_NAMES) {
    const val = env[name];
    if (!val || val.length < 4) continue;
    // Escape regex metacharacters in the secret value
    const escaped = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'g'), '[REDACTED]');
  }
  // Also redact common URL userinfo passwords: scheme://user:password@
  out = out.replace(/(postgresql:\/\/[^:\s]+:)([^@\s]+)(@)/gi, '$1[REDACTED]$3');
  out = out.replace(/(postgres:\/\/[^:\s]+:)([^@\s]+)(@)/gi, '$1[REDACTED]$3');
  return out;
}

/**
 * @param {string} id
 * @param {CheckStatus} status
 * @param {string} detail
 * @returns {CheckResult}
 */
function result(id, status, detail) {
  return { id, status, detail: redactSecrets(detail) };
}

/**
 * Check required env vars are present (names only — never values).
 * @param {Record<string, string | undefined>} [env]
 * @returns {CheckResult[]}
 */
export function checkRequiredEnv(env = process.env) {
  /** @type {CheckResult[]} */
  const out = [];
  for (const name of REQUIRED_PREFLIGHT_ENV) {
    const present = Boolean(String(env[name] || '').trim());
    out.push(
      result(
        `env:${name}`,
        present ? 'PASS' : 'FAIL',
        present ? `${name} present` : `${name} missing`
      )
    );
  }
  return out;
}

/**
 * SMTP configured + TCP reachable. SKIP if not configured.
 * @param {Record<string, string | undefined>} [env]
 * @param {{ connect?: typeof probeTcp }} [deps]
 * @returns {Promise<CheckResult>}
 */
export async function checkSmtp(env = process.env, deps = {}) {
  const host = String(env.SMTP_HOST || '').trim();
  if (!host) {
    return result('smtp', 'SKIP', 'SMTP_HOST not configured');
  }
  const port = Number(env.SMTP_PORT || 587);
  const connect = deps.connect || probeTcp;
  try {
    await connect(host, port, 5000);
    return result('smtp', 'PASS', `SMTP host reachable on port ${port}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return result('smtp', 'FAIL', `SMTP host unreachable: ${msg}`);
  }
}

/**
 * @param {string} host
 * @param {number} port
 * @param {number} timeoutMs
 */
function probeTcp(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port }, () => {
      socket.end();
      resolve(undefined);
    });
    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('timeout'));
    });
    socket.on('error', (err) => {
      socket.destroy();
      reject(err);
    });
  });
}

/**
 * Host crontab markers from cron-setup.sh. SKIP in container mode.
 * @param {PreflightMode} mode
 * @param {{ readCrontab?: () => string | null }} [deps]
 * @returns {CheckResult}
 */
export function checkHostCron(mode, deps = {}) {
  if (mode === 'container') {
    return result('host-cron', 'SKIP', 'SKIP (container mode)');
  }
  let crontab = '';
  try {
    if (deps.readCrontab) {
      crontab = deps.readCrontab() || '';
    } else {
      // Best-effort: read user crontab via child — may fail without permissions.
      // Preflight treats missing crontab as FAIL on host (operator must install).
      try {
        crontab = execSync('crontab -l', {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch {
        crontab = '';
      }
    }
  } catch {
    crontab = '';
  }

  if (!crontab.trim()) {
    return result(
      'host-cron',
      'FAIL',
      'No crontab readable — run bash scripts/cron-setup.sh on the host'
    );
  }

  const missing = CRON_MARKERS.filter((m) => !crontab.includes(m));
  if (missing.length) {
    return result(
      'host-cron',
      'FAIL',
      `crontab missing markers: ${missing.join(', ')}`
    );
  }
  return result('host-cron', 'PASS', `all ${CRON_MARKERS.length} cron markers present`);
}

/**
 * Resolve a DB URL without echoing the password.
 * @param {Record<string, string | undefined>} [env]
 */
export function resolveDatabaseUrl(env = process.env) {
  return (
    String(env.DATABASE_URL || '').trim() ||
    String(env.SUPABASE_DB_URL || '').trim() ||
    String(env.POSTGRES_URL || '').trim() ||
    ''
  );
}

/**
 * Migration state: applied vs files on disk. SKIP if no DB URL.
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   migrationsDir?: string,
 *   query?: (sql: string) => Promise<any[]>,
 * }} [opts]
 * @returns {Promise<CheckResult>}
 */
export async function checkMigrationState(opts = {}) {
  const env = opts.env || process.env;
  const dbUrl = resolveDatabaseUrl(env);
  if (!dbUrl) {
    return result('migrations', 'SKIP', 'no DATABASE_URL / SUPABASE_DB_URL / POSTGRES_URL');
  }

  const migrationsDir =
    opts.migrationsDir || path.join(REPO_ROOT, 'supabase', 'migrations');
  let files = [];
  try {
    files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
  } catch {
    return result('migrations', 'FAIL', `cannot read migrations dir: ${migrationsDir}`);
  }

  const query =
    opts.query ||
    (async (sql) => {
      const pg = await import('pg');
      const client = new pg.default.Client({ connectionString: dbUrl });
      await client.connect();
      try {
        const res = await client.query(sql);
        return res.rows;
      } finally {
        await client.end();
      }
    });

  try {
    const rows = await query(
      `SELECT version FROM public._supabase_migrations ORDER BY version`
    );
    const applied = new Set(rows.map((r) => String(r.version)));
    const pending = files.filter((f) => {
      const version = f.split('_')[0] || f;
      return !applied.has(version);
    });
    if (pending.length === 0) {
      return result(
        'migrations',
        'PASS',
        `${applied.size} applied, ${files.length} on disk, 0 pending`
      );
    }
    return result(
      'migrations',
      'FAIL',
      `${pending.length} pending migration(s): ${pending.slice(0, 5).join(', ')}${
        pending.length > 5 ? '…' : ''
      }`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Table may not exist yet
    if (/does not exist|_supabase_migrations/i.test(msg)) {
      return result(
        'migrations',
        'FAIL',
        `_supabase_migrations missing or unreadable (${files.length} files on disk)`
      );
    }
    return result('migrations', 'SKIP', `DB query failed: ${msg}`);
  }
}

/**
 * orchestration_jobs stuck/backlog counts. SKIP if no DB.
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   query?: (sql: string) => Promise<any[]>,
 * }} [opts]
 */
export async function checkOrchestrationJobs(opts = {}) {
  const env = opts.env || process.env;
  const dbUrl = resolveDatabaseUrl(env);
  if (!dbUrl) {
    return result('orchestration_jobs', 'SKIP', 'no DATABASE_URL available');
  }

  const query =
    opts.query ||
    (async (sql) => {
      const pg = await import('pg');
      const client = new pg.default.Client({ connectionString: dbUrl });
      await client.connect();
      try {
        const res = await client.query(sql);
        return res.rows;
      } finally {
        await client.end();
      }
    });

  try {
    const rows = await query(`
      SELECT
        state,
        COUNT(*)::int AS n
      FROM public.orchestration_jobs
      GROUP BY state
    `);
    const byState = Object.fromEntries(rows.map((r) => [r.state, r.n]));
    const pending = byState.pending || byState.queued || 0;
    const running = byState.running || byState.in_progress || 0;
    const failed = byState.failed || byState.dead || 0;
    const stuck = await query(`
      SELECT COUNT(*)::int AS n
      FROM public.orchestration_jobs
      WHERE state IN ('running', 'in_progress', 'pending', 'queued')
        AND COALESCE(next_run_at, created_at, now()) < now() - interval '1 hour'
    `);
    const stuckN = stuck[0]?.n ?? 0;
    const status = stuckN > 0 || failed > 50 ? 'FAIL' : 'PASS';
    return result(
      'orchestration_jobs',
      status,
      `by_state=${JSON.stringify(byState)} stuck_gt_1h=${stuckN} pending≈${pending} running≈${running} failed≈${failed}`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/does not exist/i.test(msg)) {
      return result('orchestration_jobs', 'SKIP', 'orchestration_jobs table absent');
    }
    return result('orchestration_jobs', 'SKIP', `DB query failed: ${msg}`);
  }
}

/**
 * FULFILLMENT_MODE value (informational PASS).
 * @param {Record<string, string | undefined>} [env]
 */
export function checkFulfillmentMode(env = process.env) {
  const raw = String(env.FULFILLMENT_MODE || '').trim();
  const mode = (raw || 'manual').toLowerCase();
  return result(
    'FULFILLMENT_MODE',
    'PASS',
    raw ? `FULFILLMENT_MODE=${mode}` : `FULFILLMENT_MODE unset → default "manual"`
  );
}

/**
 * Feature flag ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL (A4: only exact "true" enables).
 * @param {Record<string, string | undefined>} [env]
 */
export function checkCanonicalNodeFlag(env = process.env) {
  const raw = env.ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL;
  const enabled = raw === 'true';
  return result(
    'ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL',
    'PASS',
    enabled
      ? 'flag=ON (exact string "true")'
      : `flag=OFF (raw=${raw === undefined || raw === '' ? 'unset' : JSON.stringify(raw)})`
  );
}

/**
 * infrastructure_nodes grouped by status. SKIP if no DB.
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   query?: (sql: string) => Promise<any[]>,
 * }} [opts]
 */
export async function checkNodeStatusCounts(opts = {}) {
  const env = opts.env || process.env;
  const dbUrl = resolveDatabaseUrl(env);
  if (!dbUrl) {
    return result('infrastructure_nodes.status', 'SKIP', 'no DATABASE_URL available');
  }

  const query =
    opts.query ||
    (async (sql) => {
      const pg = await import('pg');
      const client = new pg.default.Client({ connectionString: dbUrl });
      await client.connect();
      try {
        const res = await client.query(sql);
        return res.rows;
      } finally {
        await client.end();
      }
    });

  try {
    const rows = await query(`
      SELECT COALESCE(status, '(null)') AS status, COUNT(*)::int AS n
      FROM public.infrastructure_nodes
      GROUP BY status
      ORDER BY n DESC
    `);
    const counts = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    return result(
      'infrastructure_nodes.status',
      'PASS',
      `counts=${JSON.stringify(counts)}`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/does not exist/i.test(msg)) {
      return result('infrastructure_nodes.status', 'SKIP', 'infrastructure_nodes table absent');
    }
    return result('infrastructure_nodes.status', 'SKIP', `DB query failed: ${msg}`);
  }
}

/**
 * Plain-language node-status flip readiness summary.
 * @param {{
 *   fulfillmentMode: string,
 *   flagOn: boolean,
 *   statusCounts: Record<string, number>,
 * }} input
 * @returns {CheckResult}
 */
export function summarizeNodeFlipReadiness(input) {
  const mode = (input.fulfillmentMode || 'manual').toLowerCase();
  const active = input.statusCounts.active || 0;
  const online = input.statusCounts.online || 0;
  const total = Object.values(input.statusCounts).reduce((a, b) => a + b, 0);

  if (mode !== 'auto') {
    return result(
      'node-status-flip-readiness',
      'PASS',
      `FULFILLMENT_MODE=${mode}: auto-fulfillment will NOT select a node today regardless of flag. ` +
        `Turning ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL on changes nothing until FULFILLMENT_MODE=auto. ` +
        `Nodes: active=${active} online=${online} total=${total}.`
    );
  }

  const selectsToday = active >= 1;
  if (!input.flagOn) {
    return result(
      'node-status-flip-readiness',
      'PASS',
      selectsToday
        ? `FULFILLMENT_MODE=auto + flag OFF: would select a node today (active=${active}). ` +
            `Turning flag ON would also treat healthy-equivalent statuses (e.g. online=${online}) as eligible.`
        : `FULFILLMENT_MODE=auto + flag OFF: would NOT select a node today (active=${active}, online=${online}). ` +
            `Turning flag ON ${
              online >= 1
                ? `would make auto-fulfillment reachable via online=${online} (or other canonical-healthy aliases).`
                : `still would not select a node (no healthy-equivalent rows; total=${total}).`
            }`
    );
  }

  const healthy = active + online; // Wave 0 readiness summary — full alias set lands in W0.2
  return result(
    'node-status-flip-readiness',
    'PASS',
    healthy >= 1
      ? `FULFILLMENT_MODE=auto + flag ON: would select a node today (active=${active} online=${online}).`
      : `FULFILLMENT_MODE=auto + flag ON: would NOT select a node (no healthy-equivalent rows; total=${total}).`
  );
}

/**
 * Run all checks and return structured results + exit code.
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   modeDeps?: Parameters<typeof detectMode>[0],
 *   cronDeps?: Parameters<typeof checkHostCron>[1],
 *   smtpDeps?: Parameters<typeof checkSmtp>[1],
 *   dbQuery?: (sql: string) => Promise<any[]>,
 *   migrationsDir?: string,
 *   log?: (line: string) => void,
 * }} [opts]
 */
export async function runPreflight(opts = {}) {
  const env = opts.env || process.env;
  const log = opts.log || ((line) => console.log(line));
  const modeInfo = detectMode(opts.modeDeps || { env });
  const mode = modeInfo.mode === 'unknown' ? 'host' : modeInfo.mode;

  /** @type {CheckResult[]} */
  const checks = [];

  checks.push(
    result(
      'mode',
      'PASS',
      `mode=${modeInfo.mode} source=${modeInfo.source}${modeInfo.note ? ` (${modeInfo.note})` : ''}`
    )
  );

  checks.push(...checkRequiredEnv(env));
  checks.push(await checkSmtp(env, opts.smtpDeps));
  checks.push(checkHostCron(mode, opts.cronDeps));
  checks.push(
    await checkMigrationState({
      env,
      migrationsDir: opts.migrationsDir,
      query: opts.dbQuery,
    })
  );
  checks.push(await checkOrchestrationJobs({ env, query: opts.dbQuery }));
  checks.push(checkFulfillmentMode(env));
  checks.push(checkCanonicalNodeFlag(env));

  const nodeCheck = await checkNodeStatusCounts({ env, query: opts.dbQuery });
  checks.push(nodeCheck);

  let statusCounts = {};
  if (nodeCheck.status === 'PASS') {
    const m = /counts=(\{.*\})/.exec(nodeCheck.detail);
    if (m) {
      try {
        statusCounts = JSON.parse(m[1]);
      } catch {
        statusCounts = {};
      }
    }
  }

  const fulfillmentRaw = String(env.FULFILLMENT_MODE || '').trim();
  checks.push(
    summarizeNodeFlipReadiness({
      fulfillmentMode: fulfillmentRaw || 'manual',
      flagOn: env.ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL === 'true',
      statusCounts,
    })
  );

  // Print
  log('');
  log('=== ELSxGlobal / VaultHost — Ops Preflight ===');
  log(`mode: ${modeInfo.mode} (${modeInfo.source})`);
  if (modeInfo.note) log(modeInfo.note);
  log('');

  let fails = 0;
  let passes = 0;
  let skips = 0;
  for (const c of checks) {
    const line = redactSecrets(`[${c.status}] ${c.id}: ${c.detail}`, env);
    log(line);
    if (c.status === 'FAIL') fails++;
    else if (c.status === 'PASS') passes++;
    else skips++;
  }

  log('');
  log(`Summary: ${passes} PASS, ${fails} FAIL, ${skips} SKIP`);
  log('');

  return {
    mode: modeInfo,
    checks,
    exitCode: fails > 0 ? 1 : 0,
    passes,
    fails,
    skips,
  };
}
