export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  QUERY_RUNNER_ABSENT,
  QUERY_RUNNER_SELECT,
  aggregateDatabaseMeters,
  backendCopy,
  queryRunnerForInstance,
  catalogPlans,
  connectionFields,
  defaultEngineVersion,
  defaultPort,
  engineLabel,
  isUuid,
  metersFromLiveProbe,
  observedStatus,
  planTier,
  recordedHost,
  regionLabel,
  resolveManagedDbPlan,
  sanitizeDatabaseName,
  sanitizeEngine,
  statusLabel,
  storageGbFromPlan,
  unpublishedDatabaseMeters,
  normalizeRegion,
  type DatabaseMeterValues,
  type LiveDatabaseProbe,
} from '@/lib/managed-db/inventory';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

export interface ManagedDatabase {
  id: string;
  name: string;
  engine: string;
  engineLabel: string;
  version: string;
  plan: string;
  planId: string;
  storageGb: number;
  status: string;
  statusLabel: string;
  region: string;
  regionLabel: string;
  createdAt: string;
  updatedAt: string;
  connection: ReturnType<typeof connectionFields>;
}

type DatabaseRow = {
  id: string;
  user_id?: string | null;
  name: string;
  engine?: string | null;
  version?: string | null;
  plan?: string | null;
  status?: string | null;
  host?: string | null;
  port?: number | null;
  database_name?: string | null;
  username?: string | null;
  connection_secret?: string | null;
  storage_gb?: number | null;
  region?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function credentialsRecorded(row: DatabaseRow): boolean {
  return Boolean(String(row.connection_secret || '').trim());
}

function publicDatabaseRow(row: DatabaseRow): DatabaseRow {
  const { connection_secret: _secret, ...rest } = row;
  return rest;
}

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const DB_SELECT =
  'id, user_id, name, engine, version, plan, status, host, port, database_name, username, storage_gb, region, created_at, updated_at';
const DB_SELECT_WITH_SECRET = `${DB_SELECT}, connection_secret`;

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That database name is already recorded.';
  return 'The database record was not saved.';
}

function mapDatabase(row: DatabaseRow): ManagedDatabase {
  const engine = sanitizeEngine(row.engine) || 'postgres';
  const version = String(row.version || defaultEngineVersion(engine));
  const host = recordedHost(row.host);
  const status = observedStatus(row.status, host);
  const plan = resolveManagedDbPlan(row.plan) || resolveManagedDbPlan('db-starter')!;
  return {
    id: row.id,
    name: row.name,
    engine,
    engineLabel: engineLabel(engine, version),
    version,
    plan: planTier(plan),
    planId: plan.id,
    storageGb: Number(row.storage_gb || storageGbFromPlan(plan)),
    status,
    statusLabel: statusLabel(status, host),
    region: normalizeRegion(row.region),
    regionLabel: regionLabel(row.region),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
    connection: connectionFields({ ...row, engine }),
  };
}

async function ownedDatabase(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase.from('cloud_databases').select(DB_SELECT_WITH_SECRET).in('user_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data: (data as DatabaseRow | null) || null, error };
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
    targetService: 'database',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function canProbePostgresMeters(row: DatabaseRow): boolean {
  const engine = sanitizeEngine(row.engine) || 'postgres';
  if (engine !== 'postgres') return false;
  if (!recordedHost(row.host)) return false;
  if (!credentialsRecorded(row)) return false;
  if (!String(row.username || '').trim()) return false;
  if (!String(row.database_name || '').trim()) return false;
  return true;
}

async function probeOwnedPostgresMeters(rows: DatabaseRow[]): Promise<Map<string, LiveDatabaseProbe | null>> {
  const probes = new Map<string, LiveDatabaseProbe | null>();
  const eligible = rows.filter(canProbePostgresMeters);
  if (eligible.length === 0) return probes;
  const { probeTenantDatabaseMeters } = await import('@/lib/managed-db/queryRunner');
  await Promise.all(
    eligible.map(async (row) => {
      const host = recordedHost(row.host);
      const secret = String(row.connection_secret || '').trim();
      if (!host || !secret) {
        probes.set(row.id, null);
        return;
      }
      const probe = await probeTenantDatabaseMeters({
        host,
        port: Number(row.port) > 0 ? Number(row.port) : defaultPort(row.engine),
        database: String(row.database_name),
        user: String(row.username),
        password: secret,
      });
      probes.set(row.id, probe);
    }),
  );
  return probes;
}

function metersForRow(row: DatabaseRow, probes: Map<string, LiveDatabaseProbe | null>): DatabaseMeterValues {
  if (!canProbePostgresMeters(row)) return unpublishedDatabaseMeters();
  const probe = probes.get(row.id);
  return probe ? metersFromLiveProbe(probe) : unpublishedDatabaseMeters();
}

async function listPayload(rows: DatabaseRow[]) {
  const probes = await probeOwnedPostgresMeters(rows);
  const eligible = rows.filter(canProbePostgresMeters);
  const deskMeters = aggregateDatabaseMeters(
    eligible.map((row) => probes.get(row.id) ?? null),
    eligible.length,
  );
  const liveProbe =
    deskMeters.connections != null || deskMeters.storageUsed != null || deskMeters.queryLatency != null;
  const databases = rows.map((row) => {
    const credentials =
      row.connection_secret === undefined ? undefined : credentialsRecorded(row);
    const safe = publicDatabaseRow(row);
    return {
      ...mapDatabase(safe),
      queryRunner: queryRunnerForInstance({ ...safe, credentialsRecorded: credentials }),
      meters: metersForRow(row, probes),
    };
  });
  const anySelect = rows.some((row) => {
    const safe = publicDatabaseRow(row);
    const credentials = row.connection_secret === undefined ? undefined : credentialsRecorded(row);
    return queryRunnerForInstance({ ...safe, credentialsRecorded: credentials }).available;
  });
  return {
    databases,
    projects: databases,
    stats: {
      total: databases.length,
      pending: databases.filter((row) => row.status === 'provisioning').length,
      withHost: databases.filter((row) => row.connection.published).length,
      regions: Array.from(new Set(databases.map((row) => row.regionLabel))),
    },
    catalog: {
      plans: catalogPlans(),
      engines: [
        { id: 'postgres', label: 'PostgreSQL 17' },
        { id: 'mysql', label: 'MySQL 8' },
      ],
    },
    backend: backendCopy(deskMeters, liveProbe),
    queryRunner: anySelect ? QUERY_RUNNER_SELECT : QUERY_RUNNER_ABSENT,
  };
}

async function deskGet(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to view managed databases.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'database');
    if (unpaid) return unpaid;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    const { searchParams } = new URL(req.url);
    const key = searchParams.get('id') || searchParams.get('name') || searchParams.get('database');

    const listedWithSecret = await supabase
      .from('cloud_databases')
      .select(DB_SELECT_WITH_SECRET)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    let rows: DatabaseRow[] = [];
    if (listedWithSecret.error) {
      const listed = await supabase
        .from('cloud_databases')
        .select(DB_SELECT)
        .in('user_id', ownerIds)
        .order('created_at', { ascending: false });
      if (listed.error) return err('PERSIST_FAILED', 'Databases could not be read.', { status: 503 });
      rows = (listed.data || []) as DatabaseRow[];
    } else {
      rows = (listedWithSecret.data || []) as DatabaseRow[];
    }
    const payload = await listPayload(rows);

    if (key) {
      const match = rows.find((row) => row.id === key || row.name === key);
      if (!match) return err('NOT_FOUND', 'Database not found.', { status: 404 });
      const credentials = credentialsRecorded(match);
      const safe = publicDatabaseRow(match);
      const listed = payload.databases.find((row) => row.id === match.id);
      const instanceMeters = listed?.meters || unpublishedDatabaseMeters();
      const liveProbe =
        instanceMeters.connections != null || instanceMeters.storageUsed != null || instanceMeters.queryLatency != null;
      return ok({
        ...payload,
        backend: backendCopy(instanceMeters, liveProbe),
        database: {
          ...mapDatabase(safe),
          credentialsPresent: credentials,
          queryRunner: queryRunnerForInstance({ ...safe, credentialsRecorded: credentials }),
          meters: instanceMeters,
        },
      });
    }

    return ok(payload);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    const body = parsed as Record<string, unknown>;
    const action = String(body.action || (body.name ? 'create_database' : '')).toLowerCase();
    const options = (body.options || {}) as GatewayOptions;

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage databases.', { status: 401 });
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const ownerId = created.ownerId;
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit database actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'query' || action === 'run_query' || action === 'execute_sql') {
      const databaseId = String(body.id || body.database_id || body.name || '');
      if (!databaseId) {
        return err('BAD_REQUEST', 'Database id is required to run a query.', { status: 400 });
      }
      let lookup = supabase
        .from('cloud_databases')
        .select('id, user_id, engine, host, port, database_name, username, connection_secret, status')
        .in('user_id', ownerIds);
      lookup = isUuid(databaseId) ? lookup.eq('id', databaseId) : lookup.eq('name', databaseId);
      const { data: row, error: lookupError } = await lookup.maybeSingle();
      if (lookupError) {
        return err(
          'QUERY_RUNNER_ABSENT',
          'Query runner is not attached. SQL from this desk is not executed.',
          { status: 501 },
        );
      }
      if (!row) return err('NOT_FOUND', 'Database not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(row.user_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to query this database.', { status: 403 });
      }
      const host = recordedHost(row.host);
      const secret = String(row.connection_secret || '').trim();
      if (!host || !secret || !row.username || !row.database_name || String(row.engine || 'postgres') !== 'postgres') {
        return err(
          'QUERY_RUNNER_ABSENT',
          'Query runner is not attached. SQL from this desk is not executed.',
          { status: 501 },
        );
      }
      try {
        const { runTenantReadOnlyQuery } = await import('@/lib/managed-db/queryRunner');
        const result = await runTenantReadOnlyQuery({
          host,
          port: Number(row.port) || 5432,
          database: String(row.database_name),
          user: String(row.username),
          password: secret,
          sql: String(body.sql || body.query || ''),
          params: Array.isArray(body.params) ? body.params : [],
        });
        return ok({ rows: result.rows, rowCount: result.rowCount, read_only: true });
      } catch (e) {
        const { DomainError } = await import('@/lib/modules/errors');
        if (e instanceof DomainError) {
          return err('QUERY_FAILED', e.message, { status: e.status });
        }
        return err('QUERY_FAILED', 'The database did not run that query.', { status: 503 });
      }
    }

    if (action === 'create_database' || action === 'create') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create_managed_database', { category: 'managed_db' });
      if (blocked) return blocked;

      const name = sanitizeDatabaseName(body.name);
      if (!name) {
        return err('BAD_REQUEST', 'Database name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
      }
      const engine = sanitizeEngine(body.engine);
      if (!engine) return err('BAD_REQUEST', 'Engine must be postgres or mysql.', { status: 400 });
      const plan = resolveManagedDbPlan(body.planId || body.plan);
      if (!plan) return err('BAD_REQUEST', 'Choose a managed database plan from the catalog.', { status: 400 });
      const region = normalizeRegion(body.region);

      const { data: existing } = await supabase
        .from('cloud_databases')
        .select('id')
        .eq('user_id', ownerId)
        .eq('name', name)
        .maybeSingle();
      if (existing) return err('CONFLICT', 'That database name is already on this account.', { status: 409 });

      const gateway = await gatewayOrContinue(
        user.id,
        'create_managed_database',
        `database://projects/${name}`,
        { name, engine, plan: plan.id, region },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_databases')
        .insert({
          user_id: ownerId,
          tenant_id: ownerId,
          name,
          engine,
          version: defaultEngineVersion(engine),
          plan: planTier(plan),
          status: 'provisioning',
          host: null,
          port: null,
          database_name: null,
          username: null,
          storage_gb: storageGbFromPlan(plan),
          region,
        })
        .select(DB_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      return ok({
        status: 'executed',
        database: mapDatabase(inserted as DatabaseRow),
        gateway: gateway.result,
        queryRunner: QUERY_RUNNER_ABSENT,
      });
    }

    if (action === 'delete_database' || action === 'delete') {
      const id = String(body.id || body.databaseId || '');
      if (!id) return err('BAD_REQUEST', 'Database ID is required.', { status: 400 });
      const { data: existing, error: readError } = await ownedDatabase(supabase, ownerIds, id);
      if (readError) return err('PERSIST_FAILED', 'The database could not be read.', { status: 503 });
      if (!existing) return ok({ status: 'executed', message: 'Database record already deleted.' });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String((existing as { user_id?: string }).user_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to delete this database.', { status: 403 });
      }

      const gateway = await gatewayOrContinue(
        user.id,
        'delete',
        `database://projects/${existing.id}`,
        { databaseId: existing.id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { error } = await supabase.from('cloud_databases').delete().eq('id', existing.id).eq('user_id', String((existing as { user_id?: string }).user_id || user.id));
      if (error) return err('PERSIST_FAILED', 'The database record was not deleted.', { status: 503 });
      return ok({ status: 'executed', message: 'Database record deleted.', gateway: gateway.result });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action || 'none'}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('projectRef') || body.id || body.projectRef || '');
    if (!id) return err('BAD_REQUEST', 'Database ID is required.', { status: 400 });

    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ action: 'delete_database', id, options: body.options }),
    });
    return deskPost(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The database could not be deleted.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.managed-sql', { GET: deskGet, POST: deskPost, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
