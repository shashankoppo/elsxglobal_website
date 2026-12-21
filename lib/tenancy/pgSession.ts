/**
 * PR-C — PG session tenant binding via SET LOCAL (single transaction).
 * PostgREST service_role cannot retain GUCs across HTTP calls; use a raw
 * `pg` client when enforcement must scope SQL to the verified tenant.
 */
import type { PoolClient } from 'pg';
import type { TenantContext } from '@vaulthost/contracts';

const GUC = 'app.current_tenant_id';

/** Bind tenant for the remainder of the current transaction (SET LOCAL). */
export async function setLocalTenantId(
  client: PoolClient,
  ctx: TenantContext
): Promise<void> {
  if (ctx.tenantSource !== 'app_metadata') {
    throw new Error('Refuse SET LOCAL for non-app_metadata tenant source');
  }
  await client.query(`SELECT set_config($1, $2, true)`, [GUC, ctx.tenantId]);
}

/**
 * Run `fn` inside a transaction with app.current_tenant_id bound.
 * Caller supplies an already-connected PoolClient.
 */
export async function withTenantLocal<T>(
  client: PoolClient,
  ctx: TenantContext,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await client.query('BEGIN');
  try {
    await setLocalTenantId(client, ctx);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  }
}

/** SQL fragment helpers for policies / proofs (documentation + tests). */
export const TENANT_GUC = GUC;
export const TENANT_GUC_SQL = `current_setting('${GUC}', true)`;
