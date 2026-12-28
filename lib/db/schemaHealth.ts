/**
 * Critical schema readiness probes for migrate assert, /api/health, and smoke tests.
 * Never returns internal SQL errors to public callers — only structured readiness.
 */

import {
  ensurePaymentSettingsTable,
  ensureSiteSettingsTable,
  withPgClient,
} from '@/lib/db/pgFallback';

export const CRITICAL_TABLES = [
  'payment_settings',
  'site_settings',
  'hosting_orders',
  'hosting_plans',
  'hosting_services',
  'admin_users',
  'transactions',
  'payment_transactions',
] as const;

export type CriticalTable = (typeof CRITICAL_TABLES)[number];

export interface SchemaHealthResult {
  ready: boolean;
  missing: string[];
  claimFunction: boolean;
  healed: boolean;
}

export async function listMissingCriticalTables(): Promise<string[]> {
  return withPgClient(async (client) => {
    const res = await client.query(
      `
      SELECT want.name AS name
      FROM unnest($1::text[]) AS want(name)
      WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.tables t
        WHERE t.table_schema = 'public' AND t.table_name = want.name
      );
      `,
      [CRITICAL_TABLES as unknown as string[]]
    );
    return (res.rows || []).map((r: { name: string }) => String(r.name));
  });
}

export async function hasClaimOrderFunction(): Promise<boolean> {
  return withPgClient(async (client) => {
    const res = await client.query(
      `
      SELECT 1 AS ok
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'claim_order_for_fulfillment'
      LIMIT 1;
      `
    );
    return (res.rows || []).length > 0;
  });
}

/**
 * Probe + best-effort heal for settings tables that historically failed to apply.
 */
export async function probeAndHealSchema(opts?: {
  heal?: boolean;
}): Promise<SchemaHealthResult> {
  const heal = opts?.heal !== false;
  let missing = await listMissingCriticalTables().catch(() => [...CRITICAL_TABLES]);
  let healed = false;

  if (heal && (missing.includes('payment_settings') || missing.includes('site_settings'))) {
    if (missing.includes('payment_settings')) {
      const r = await ensurePaymentSettingsTable();
      if (r.ok) healed = true;
    }
    if (missing.includes('site_settings')) {
      const r = await ensureSiteSettingsTable();
      if (r.ok) healed = true;
    }
    missing = await listMissingCriticalTables().catch(() => missing);
  }

  const claimFunction = await hasClaimOrderFunction().catch(() => false);

  return {
    ready: missing.length === 0 && claimFunction,
    missing,
    claimFunction,
    healed,
  };
}
