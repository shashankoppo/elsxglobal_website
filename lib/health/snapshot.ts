import { withPgClient, healPostgrestSchema } from '@/lib/db/pgFallback';
import { probeAndHealSchema } from '@/lib/db/schemaHealth';

export type HealthSnapshot = {
  status: 'healthy' | 'degraded';
  timestamp: string;
  uptime: number;
  version: string;
  auth: { status: string };
  database: {
    configured: boolean;
    hasServiceRoleKey: boolean;
    hasDirectDbUrl: boolean;
    directPostgres: string;
    healAttempted: boolean;
    status: string;
    latencyMs: number;
  };
  schema: {
    ready: boolean;
    missingCount: number;
    claimFunction: boolean;
    healed: boolean;
  };
  vaultModule: string | null;
};

let lastSchemaProbeAt = 0;
let cachedSchema: HealthSnapshot['schema'] | null = null;

async function getSchemaStatus(directPgOk: boolean): Promise<HealthSnapshot['schema']> {
  if (!directPgOk) {
    return { ready: false, missingCount: -1, claimFunction: false, healed: false };
  }
  const now = Date.now();
  if (cachedSchema && now - lastSchemaProbeAt < 30_000) {
    return cachedSchema;
  }
  try {
    const result = await probeAndHealSchema({ heal: true });
    cachedSchema = {
      ready: result.ready,
      missingCount: result.missing.length,
      claimFunction: result.claimFunction,
      healed: result.healed,
    };
    lastSchemaProbeAt = now;
    return cachedSchema;
  } catch {
    return { ready: false, missingCount: -1, claimFunction: false, healed: false };
  }
}

type Snapshot = { httpStatus: number; body: HealthSnapshot };
let cachedSnapshot: { at: number; value: Snapshot } | null = null;
let inflightSnapshot: Promise<Snapshot> | null = null;

/** In-process health used by /api/health and /api/status. No public hairpin. */
export async function collectHealthSnapshot(opts?: { heal?: boolean }): Promise<Snapshot> {
  if (opts?.heal === true) return probeHealth(opts);
  if (cachedSnapshot && Date.now() - cachedSnapshot.at < 5_000) return cachedSnapshot.value;
  if (!inflightSnapshot) {
    inflightSnapshot = probeHealth(opts)
      .then((value) => {
        cachedSnapshot = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflightSnapshot = null;
      });
  }
  return inflightSnapshot;
}

async function probeHealth(opts?: { heal?: boolean }): Promise<Snapshot> {
  const allowHeal = opts?.heal === true;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY);
  const hasDbUrl = Boolean(process.env.DATABASE_URL);

  let dbStatus = 'unconfigured';
  let latencyMs = -1;
  let directPgStatus = 'unconfigured';
  let healAttempted = false;

  const directProbe = hasDbUrl
    ? (async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            withPgClient(async (client) => {
              await client.query('SELECT 1');
            }).then(
              () => 'connected' as const,
              () => 'error' as const,
            ),
            new Promise<'error'>((resolve) => {
              timer = setTimeout(() => resolve('error'), 4000);
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      })()
    : Promise.resolve('unconfigured' as const);
  const authTarget = process.env.GOTRUE_URL || 'http://auth:9999';
  const authProbe = fetch(`${authTarget}/health`, { signal: AbortSignal.timeout(3000) }).then(
    (res) => (res.ok ? 'connected' : 'error'),
    () => 'unreachable',
  );

  const restBase = (() => {
    const raw = (supabaseUrl || '').replace(/\/+$/, '');
    if (raw && /elsxglobal\.com/i.test(raw)) return 'http://api-gw:8000';
    return raw;
  })();

  if (restBase && anonKey) {
    const start = Date.now();
    try {
      // A one-row read is far cheaper than serializing the whole OpenAPI document.
      const res = await fetch(`${restBase}/rest/v1/hosting_plans?select=id&limit=1`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      latencyMs = Date.now() - start;
      await res.body?.cancel().catch(() => undefined);
      if (res.ok || res.status === 200 || res.status === 404) {
        dbStatus = 'connected';
      } else {
        dbStatus = 'error';
        if (allowHeal && res.status === 503 && (await directProbe) === 'connected') {
          healAttempted = true;
          await healPostgrestSchema().catch(() => {});
        }
      }
    } catch {
      latencyMs = Date.now() - start;
      dbStatus = 'unreachable';
    }
  }

  const [direct, authStatus] = await Promise.all([directProbe, authProbe]);
  directPgStatus = direct;
  const authError = authStatus !== 'connected';

  const schema = await getSchemaStatus(directPgStatus === 'connected');
  const isHealthy = dbStatus === 'connected' && !authError;

  return {
    httpStatus: isHealthy ? 200 : 503,
    body: {
      status: isHealthy ? (schema.ready ? 'healthy' : 'degraded') : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '0.1.0',
      auth: { status: authStatus },
      database: {
        configured: Boolean(restBase && anonKey),
        hasServiceRoleKey: hasServiceKey,
        hasDirectDbUrl: hasDbUrl,
        directPostgres: directPgStatus,
        healAttempted,
        status: dbStatus,
        latencyMs,
      },
      schema: {
        ready: schema.ready,
        missingCount: schema.missingCount,
        claimFunction: schema.claimFunction,
        healed: schema.healed,
      },
      vaultModule: (await import('@/lib/platform/vaultModule')).readVaultModule(),
    },
  };
}
