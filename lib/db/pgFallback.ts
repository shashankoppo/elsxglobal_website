/**
 * Direct PostgreSQL fallback and PostgREST self-healing helper.
 * Used on the server whenever PostgREST returns PGRST002 (schema cache unavailable)
 * or HTTP 503 during container boot / migration windows.
 */

const ALLOWED_TABLES = new Set([
  'payment_settings',
  'site_settings',
  'provisioning_settings',
  'integrations',
  'infrastructure_nodes',
  'hosting_plans',
  'hosting_addons',
  'hosting_coupons',
  'hosting_orders',
  'hosting_services',
  'hosting_invoices',
  'support_tickets',
  'admin_users',
  'email_log',
  'leads',
  'payment_transactions',
  'transactions',
  'credit_balances',
  'credit_ledger',
  'subscriptions',
  'resellers',
  'reseller_customers',
  'reseller_webhook_endpoints',
  'reseller_webhook_deliveries',
  'partner_applications',
  'iam_bindings',
  'pam_grants',
  'tax_records',
  'credit_notes',
  'organizations',
  'organization_members',
  'notifications',
  'notification_preferences',
  'admin_notifications',
  'staff_login_events',
  'hosting_plan_revisions',
  'sales_quotes',
  'sales_quote_lines',
  'sales_quote_revisions',
  'mail_template_overrides',
  'platform_bus_events',
  'access_rate_policies',
  'resource_allocations',
  'resource_allocation_events',
  'automation_rules',
  'automation_runs',
  'wallet_topups',
  'renewal_payment_links',
  'domain_operations',
]);

/** Exported for allowlist drift tests (W0.3). */
export function getPgFallbackAllowedTables(): ReadonlySet<string> {
  return ALLOWED_TABLES;
}

function assertSafeIdentifier(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return `"${name}"`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientDbConnectError(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  const code = String(e?.code || '');
  const msg = String(e?.message || err || '');
  return (
    code === 'EAI_AGAIN' ||
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    /getaddrinfo EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET/i.test(msg)
  );
}

/**
 * Compose service name is `db` (stable on the project network).
 * container_name `supabase-db` is legacy and flaky under Coolify multi-network DNS (EAI_AGAIN).
 * Always prefer `@db` first; only keep `@supabase-db` as a last-resort alternate.
 */
function expandDbUrl(url: string): { preferred: string[]; lastResort: string[] } {
  const preferred: string[] = [];
  const lastResort: string[] = [];
  if (url.includes('@supabase-db:') || url.includes('@supabase-db/')) {
    preferred.push(url.replace(/@supabase-db(?=[:/])/g, '@db'));
    lastResort.push(url);
  } else if (url.includes('@db:') || url.includes('@db/')) {
    preferred.push(url);
  } else {
    preferred.push(url);
  }
  return { preferred, lastResort };
}

export function getCandidateDatabaseUrls(): string[] {
  const dbPass = process.env.POSTGRES_PASSWORD;
  if (!dbPass) {
    throw new Error('POSTGRES_PASSWORD environment variable is required');
  }
  const raw = [
    process.env.DATABASE_URL,
    process.env.SUPABASE_DB_URL,
    process.env.POSTGRES_URL,
    `postgresql://postgres:${dbPass}@db:5432/postgres`,
  ].filter((u): u is string => Boolean(u && !u.includes('placeholder')));

  const seen = new Set<string>();
  const preferred: string[] = [];
  const lastResort: string[] = [];

  for (const url of raw) {
    const expanded = expandDbUrl(url);
    for (const variant of expanded.preferred) {
      if (seen.has(variant)) continue;
      seen.add(variant);
      preferred.push(variant);
    }
    for (const variant of expanded.lastResort) {
      if (seen.has(variant)) continue;
      seen.add(variant);
      lastResort.push(variant);
    }
  }

  return [...preferred, ...lastResort];
}

export function isPostgrestUnavailable(errOrRes: any): boolean {
  if (!errOrRes) return false;
  const code = String(errOrRes.code || errOrRes?.error?.code || '');
  const msg = String(errOrRes.message || errOrRes?.error?.message || errOrRes || '');
  const status = Number(errOrRes.status || 0);
  return (
    code.startsWith('PGRST00') ||
    code === 'PGRST205' ||
    code.startsWith('GATEWAY_') ||
    status === 429 || status === 502 || status === 503 || status === 504 ||
    /schema cache|Could not find the table|PGRST00|PGRST205|Service Unavailable|HTTP (429|50[234])|Too Many Requests|Bad Gateway|Gateway Time-?out|fetch failed|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ENOTFOUND|ETIMEDOUT|socket hang up|TypeError:\s*fetch/i.test(
      msg
    )
  );
}

/** Safe message for admin/API clients — never includes Docker hostnames or PG internals. */
export function publicDbErrorMessage(err: unknown): string {
  const msg = String((err as { message?: string })?.message || err || '');

  // Schema / constraint failures are NOT connectivity — do not gaslight admins.
  if (
    /violates not-null|null value in column|duplicate key|unique constraint|check constraint|foreign key|invalid input syntax|permission denied for/i.test(
      msg
    )
  ) {
    if (/invoice_number/i.test(msg)) {
      return 'Refund bookkeeping failed: invoice number is required. Retry — this build fixes the insert.';
    }
    if (/credit_notes/i.test(msg)) {
      return 'Order was updated but credit-note write failed. Check Credit Notes desk or retry.';
    }
    return 'Database rejected the write (schema or constraint). Check server logs; this is not a connection outage.';
  }

  if (
    /getaddrinfo|EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|fetch failed|Direct PostgreSQL|supabase-db|api-gw|:5432|password authentication|schema cache|Could not find the table|PGRST00|PGRST205|Service Unavailable|Too Many Requests|Bad Gateway|Gateway Time-?out|HTTP (429|50[234])/i.test(
      msg
    )
  ) {
    return 'Database temporarily unreachable. Wait a few seconds and retry.';
  }

  // Strip accidental internal identifiers if a raw message slips through.
  if (/relation |column /i.test(msg) && /does not exist/i.test(msg)) {
    return 'Database schema mismatch. Run migrations and retry.';
  }

  return 'Internal Server Error';
}

const POOL_MAX = 12;
type PgState = { key: string; pool: any; url: string };
const pgGlobal = globalThis as unknown as { __elsxPg?: Promise<PgState> };

function pgConfig(connectionString: string) {
  return {
    connectionString,
    connectionTimeoutMillis: 4000,
    ssl: /sslmode=require|supabase\.co|aws\./.test(connectionString) ? { rejectUnauthorized: false } : undefined,
  };
}

function unavailable(cause: unknown): Error {
  // Never leak internal hostnames / DNS codes to callers that may surface them in UI.
  const safe = new Error('Direct PostgreSQL connection unavailable');
  (safe as any).cause = cause;
  return safe;
}

async function openPool(urls: string[], key: string): Promise<PgState> {
  // @ts-ignore
  const pg: any = await import('pg');
  const Pool = pg.default?.Pool || pg.Pool;
  let lastError: unknown = null;
  for (const url of urls) {
    const pool = new Pool({ ...pgConfig(url), max: POOL_MAX, idleTimeoutMillis: 30_000, keepAlive: true, allowExitOnIdle: true });
    pool.on('error', () => undefined);
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await pool.query('SELECT 1');
        return { key, pool, url };
      } catch (err) {
        lastError = err;
        if (!isTransientDbConnectError(err) || attempt === 3) break;
        // Docker embedded DNS often returns EAI_AGAIN under brief load — backoff + retry.
        await sleep(100 * attempt);
      }
    }
    await pool.end().catch(() => undefined);
  }
  throw unavailable(lastError);
}

function getPool(): Promise<PgState> {
  const urls = getCandidateDatabaseUrls();
  const key = urls.join('|');
  const current = pgGlobal.__elsxPg;
  if (current) {
    return current.then((state) => {
      if (state.key === key) return state;
      state.pool.end().catch(() => undefined);
      pgGlobal.__elsxPg = undefined;
      return getPool();
    });
  }
  const next = openPool(urls, key);
  pgGlobal.__elsxPg = next;
  next.catch(() => {
    if (pgGlobal.__elsxPg === next) pgGlobal.__elsxPg = undefined;
  });
  return next;
}

async function acquire(state: PgState): Promise<{ client: any; release: (broken: boolean) => void }> {
  const { pool } = state;
  // Nested callers can hold every pooled connection; overflow instead of deadlocking.
  if (pool.totalCount >= POOL_MAX && pool.idleCount === 0) {
    // @ts-ignore
    const pg: any = await import('pg');
    const Client = pg.default?.Client || pg.Client;
    const client = new Client(pgConfig(state.url));
    client.on('error', () => undefined);
    await client.connect();
    return { client, release: () => void client.end().catch(() => undefined) };
  }
  const client = await pool.connect();
  return { client, release: (broken) => client.release(broken || undefined) };
}

export async function withPgClient<T>(fn: (client: any) => Promise<T>): Promise<T> {
  const state = await getPool();
  let handle: Awaited<ReturnType<typeof acquire>>;
  try {
    handle = await acquire(state);
  } catch (err) {
    throw unavailable(err);
  }
  let broken = false;
  try {
    return await fn(handle.client);
  } catch (err) {
    broken = true;
    throw unavailable(err);
  } finally {
    handle.release(broken);
  }
}

let lastRepairAttempt = 0;

/**
 * Self-heals common PostgREST PGRST002 causes (missing schema, role overrides,
 * or missing authenticator grants) and dispatches schema/config reload signals.
 */
export async function healPostgrestSchema(): Promise<{ ok: boolean; detail?: string }> {
  const now = Date.now();
  if (now - lastRepairAttempt < 60_000) {
    return { ok: true, detail: 'debounced' };
  }
  lastRepairAttempt = now;

  try {
    await withPgClient(async (client) => {
      await client.query(`
        CREATE SCHEMA IF NOT EXISTS public;
        CREATE SCHEMA IF NOT EXISTS graphql_public;
        CREATE SCHEMA IF NOT EXISTS storage;
        CREATE SCHEMA IF NOT EXISTS extensions;

        ALTER ROLE authenticator RESET pgrst.db_schemas;
        ALTER ROLE authenticator SET search_path TO public, graphql_public, extensions;

        GRANT USAGE ON SCHEMA public, graphql_public, extensions TO authenticator, anon, authenticated, service_role;
        GRANT USAGE ON SCHEMA storage TO authenticator, postgres, service_role;
        -- Runtime repair only refreshes PostgREST. Table and routine grants are
        -- owned by scripts/migrate.mjs, which keeps service-only objects private.
        GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
        GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

        NOTIFY pgrst, 'reload config';
        NOTIFY pgrst, 'reload schema';
      `);
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, detail: err?.message || 'Repair failed' };
  }
}

/**
 * Ensures payment_settings exists + is granted for PostgREST.
 * Used when schema-cache misses (PGRST205) or direct PG upsert fails with undefined_table.
 */
export async function ensurePaymentSettingsTable(): Promise<{ ok: boolean; detail?: string }> {
  try {
    await withPgClient(async (client) => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.payment_settings (
          id int PRIMARY KEY DEFAULT 1,
          razorpay_enabled boolean NOT NULL DEFAULT false,
          razorpay_key_id text DEFAULT '',
          razorpay_key_secret text DEFAULT '',
          razorpay_mode text NOT NULL DEFAULT 'sandbox',
          razorpay_webhook_secret text DEFAULT '',
          upi_enabled boolean NOT NULL DEFAULT true,
          upi_id text DEFAULT '',
          upi_display_name text DEFAULT 'ELSxGlobal',
          bank_transfer_enabled boolean NOT NULL DEFAULT false,
          bank_details jsonb DEFAULT '{}'::jsonb,
          bank_account_name text DEFAULT '',
          bank_account_number text DEFAULT '',
          bank_ifsc text DEFAULT '',
          bank_name text DEFAULT '',
          custom_qr_image_url text DEFAULT '',
          stripe_enabled boolean NOT NULL DEFAULT false,
          stripe_publishable_key text DEFAULT '',
          stripe_secret_key text DEFAULT '',
          stripe_webhook_secret text DEFAULT '',
          updated_at timestamptz NOT NULL DEFAULT now(),
          CONSTRAINT payment_settings_single_row CHECK (id = 1)
        );

        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_webhook_secret text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_name text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_number text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_ifsc text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_name text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_enabled boolean NOT NULL DEFAULT false;
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_publishable_key text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_secret_key text DEFAULT '';
        ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_webhook_secret text DEFAULT '';

        ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;

        GRANT ALL ON TABLE public.payment_settings TO postgres, service_role, authenticator;
        GRANT SELECT, INSERT, UPDATE ON TABLE public.payment_settings TO authenticated;

        INSERT INTO public.payment_settings (id) VALUES (1)
        ON CONFLICT (id) DO NOTHING;

        NOTIFY pgrst, 'reload schema';
        NOTIFY pgrst, 'reload config';
      `);
    });
    // Reset heal debounce so a follow-up grant/reload can run immediately.
    lastRepairAttempt = 0;
    await healPostgrestSchema();
    return { ok: true };
  } catch (err: any) {
    return { ok: false, detail: err?.message || 'ensurePaymentSettingsTable failed' };
  }
}

export async function ensureSiteSettingsTable(): Promise<{ ok: boolean; detail?: string }> {
  try {
    await withPgClient(async (client) => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.site_settings (
          id int PRIMARY KEY DEFAULT 1,
          org_name text NOT NULL DEFAULT 'EvolucentSphere',
          tagline text DEFAULT 'Enterprise Technology Solutions',
          support_email text DEFAULT 'support@evolucentsphere.com',
          support_phone text DEFAULT '+917247558873',
          trust_badges jsonb NOT NULL DEFAULT '[]'::jsonb,
          seo_defaults jsonb DEFAULT '{}'::jsonb,
          updated_at timestamptz NOT NULL DEFAULT now(),
          CONSTRAINT site_settings_single_row CHECK (id = 1)
        );

        ALTER TABLE public.site_settings
          ADD COLUMN IF NOT EXISTS new_customer_purchases_open boolean NOT NULL DEFAULT true;

        ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
        GRANT ALL ON TABLE public.site_settings TO postgres, service_role, authenticator;
        GRANT SELECT ON TABLE public.site_settings TO anon, authenticated;
        GRANT INSERT, UPDATE ON TABLE public.site_settings TO authenticated;

        INSERT INTO public.site_settings (id) VALUES (1)
        ON CONFLICT (id) DO NOTHING;

        NOTIFY pgrst, 'reload schema';
        NOTIFY pgrst, 'reload config';
      `);
    });
    lastRepairAttempt = 0;
    await healPostgrestSchema();
    return { ok: true };
  } catch (err: any) {
    return { ok: false, detail: err?.message || 'ensureSiteSettingsTable failed' };
  }
}

export async function pgGetSingleRow(table: string, idValue: string | number = 1): Promise<Record<string, any> | null> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  return withPgClient(async (client) => {
    const res = await client.query(`SELECT * FROM public.${t} WHERE id = $1 LIMIT 1`, [idValue]);
    return res.rows?.[0] || null;
  });
}

export async function pgListTable(table: string, orderColumn = 'created_at', ascending = false): Promise<any[]> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  const o = assertSafeIdentifier(orderColumn);
  const dir = ascending ? 'ASC' : 'DESC';
  return withPgClient(async (client) => {
    try {
      const res = await client.query(`SELECT * FROM public.${t} ORDER BY ${o} ${dir}`);
      return res.rows || [];
    } catch {
      const res = await client.query(`SELECT * FROM public.${t}`);
      return res.rows || [];
    }
  });
}

/**
 * Parameterized upsert against valid columns actually existing in information_schema
 * so extra UI fields never fail with unknown column errors.
 */
export async function pgUpsertRow(
  table: string,
  row: Record<string, any>,
  conflictColumn = 'id'
): Promise<Record<string, any> | null> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  const conflictCol = assertSafeIdentifier(conflictColumn);

  return withPgClient(async (client) => {
    const colRes = await client.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      [table]
    );
    const columnTypes = new Map<string, string>(
      (colRes.rows || []).map((r: any) => [String(r.column_name), String(r.data_type)])
    );

    const validEntries = Object.entries(row).filter(
      ([k, v]) => columnTypes.has(k) && v !== undefined
    );

    if (validEntries.length === 0) return null;

    const colsSql = validEntries.map(([k]) => assertSafeIdentifier(k)).join(', ');
    const placeholders = validEntries.map((_, idx) => `$${idx + 1}`).join(', ');
    const values = validEntries.map(([k, v]) => {
      const dt = columnTypes.get(k);
      if ((dt === 'jsonb' || dt === 'json') && typeof v !== 'string' && v !== null) {
        return JSON.stringify(v);
      }
      return v;
    });

    const updateCols = validEntries
      .map(([k]) => k)
      .filter((k) => k !== conflictColumn);

    const updateSql =
      updateCols.length > 0
        ? updateCols
            .map((k) => `${assertSafeIdentifier(k)} = EXCLUDED.${assertSafeIdentifier(k)}`)
            .join(', ')
        : `${conflictCol} = EXCLUDED.${conflictCol}`;

    const sql = `
      INSERT INTO public.${t} (${colsSql})
      VALUES (${placeholders})
      ON CONFLICT (${conflictCol}) DO UPDATE SET ${updateSql}
      RETURNING *;
    `;
    const res = await client.query(sql, values);
    return res.rows?.[0] || null;
  });
}

export async function pgDeleteById(table: string, id: string, idColumn = 'id'): Promise<void> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  const c = assertSafeIdentifier(idColumn);
  await withPgClient(async (client) => {
    await client.query(`DELETE FROM public.${t} WHERE ${c} = $1`, [id]);
  });
}

export async function pgFindOneByColumn(
  table: string,
  column: string,
  value: string | number
): Promise<Record<string, any> | null> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  const c = assertSafeIdentifier(column);
  return withPgClient(async (client) => {
    const res = await client.query(`SELECT * FROM public.${t} WHERE ${c} = $1 LIMIT 1`, [value]);
    return res.rows?.[0] || null;
  });
}

export async function pgInsertRow(
  table: string,
  row: Record<string, any>
): Promise<Record<string, any> | null> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);

  return withPgClient(async (client) => {
    const colRes = await client.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      [table]
    );
    const columnTypes = new Map<string, string>(
      (colRes.rows || []).map((r: any) => [String(r.column_name), String(r.data_type)])
    );

    const validEntries = Object.entries(row).filter(
      ([k, v]) => columnTypes.has(k) && v !== undefined
    );
    if (validEntries.length === 0) return null;

    const colsSql = validEntries.map(([k]) => assertSafeIdentifier(k)).join(', ');
    const placeholders = validEntries.map((_, idx) => `$${idx + 1}`).join(', ');
    const values = validEntries.map(([k, v]) => {
      const dt = columnTypes.get(k);
      if ((dt === 'jsonb' || dt === 'json') && typeof v !== 'string' && v !== null) {
        return JSON.stringify(v);
      }
      return v;
    });

    const sql = `
      INSERT INTO public.${t} (${colsSql})
      VALUES (${placeholders})
      RETURNING *;
    `;
    const res = await client.query(sql, values);
    return res.rows?.[0] || null;
  });
}

export async function pgUpdateWhere(
  table: string,
  patch: Record<string, any>,
  whereColumn: string,
  whereValue: string | number
): Promise<Record<string, any> | null> {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`Table not allowed: ${table}`);
  const t = assertSafeIdentifier(table);
  const wc = assertSafeIdentifier(whereColumn);

  return withPgClient(async (client) => {
    const colRes = await client.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      [table]
    );
    const columnTypes = new Map<string, string>(
      (colRes.rows || []).map((r: any) => [String(r.column_name), String(r.data_type)])
    );

    const validEntries = Object.entries(patch).filter(
      ([k, v]) => columnTypes.has(k) && v !== undefined
    );
    if (validEntries.length === 0) return null;

    const setSql = validEntries
      .map(([k], idx) => `${assertSafeIdentifier(k)} = $${idx + 1}`)
      .join(', ');
    const values = validEntries.map(([k, v]) => {
      const dt = columnTypes.get(k);
      if ((dt === 'jsonb' || dt === 'json') && typeof v !== 'string' && v !== null) {
        return JSON.stringify(v);
      }
      return v;
    });
    values.push(whereValue);

    const sql = `
      UPDATE public.${t}
      SET ${setSql}
      WHERE ${wc} = $${values.length}
      RETURNING *;
    `;
    const res = await client.query(sql, values);
    return res.rows?.[0] || null;
  });
}
