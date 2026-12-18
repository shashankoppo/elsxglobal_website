/**
 * A1 — Test DB guard. Every DB test harness refuses to run unless:
 *  1. TEST_DB_GUARD=1
 *  2. DB host is localhost / 127.0.0.1 / ::1 / or a known compose service name
 * Never connect any test to production.
 */

const ALLOWED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'db',
  'supabase-db',
  'elsxglobal-harness-db',
]);

export class TestDbGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TestDbGuardError';
  }
}

export function parseDatabaseHost(databaseUrl: string): string {
  try {
    const u = new URL(databaseUrl);
    return u.hostname;
  } catch {
    // postgresql://user:pass@host:port/db — URL may fail if password has special chars
    const m = databaseUrl.match(/@([^/:?]+)(?::\d+)?\//);
    if (m) return m[1];
    throw new TestDbGuardError(`Cannot parse DATABASE_URL host`);
  }
}

/**
 * Throws unless the process is explicitly guarded and the URL host is safe.
 * Call at the top of every DB-backed invariant / integration test.
 */
export function assertTestDbGuard(databaseUrl?: string): string {
  if (process.env.TEST_DB_GUARD !== '1') {
    throw new TestDbGuardError(
      'TEST_DB_GUARD=1 is required to run DB tests. Use: npm run test:db-harness'
    );
  }

  const url =
    databaseUrl ||
    process.env.DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.POSTGRES_URL ||
    '';

  if (!url.trim()) {
    throw new TestDbGuardError('DATABASE_URL is required when TEST_DB_GUARD=1');
  }

  if (/elsxglobal\.com|prod|production/i.test(url) && !/localhost|127\.0\.0\.1/.test(url)) {
    throw new TestDbGuardError('Refusing DATABASE_URL that looks like production');
  }

  const host = parseDatabaseHost(url);
  if (!ALLOWED_HOSTS.has(host)) {
    throw new TestDbGuardError(
      `Refusing DB host "${host}" — allowed: ${[...ALLOWED_HOSTS].join(', ')}`
    );
  }

  return url;
}
