/**
 * @module lib/action-gateway/audit-logger.ts
 *
 * Immutable HMAC-SHA256 Chained Audit Logger — Action Gateway
 * ═══════════════════════════════════════════════════════════
 *
 * Every mutation passing through the Action Gateway emits a tamper-evident,
 * cryptographically chained audit log entry (`hmac_signature` chained via
 * `previous_log_hash`).
 *
 * Persists via service_role to `public.action_gateway_audit_logs` and mirrors
 * into an in-memory ring buffer (for unit tests and resilience when DB is offline).
 */

import crypto from 'crypto';
import { AuditLogEntry, RiskTier, TargetService, ActionActor } from './types';

function getAuditSecret(): string {
  const secret = process.env.AUDIT_SIGNING_KEY || process.env.ADMIN_SECRET || '';
  if (secret) return secret;
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return 'vaulthost_audit_test_signing_key_v1';
  }
  throw new Error('AUDIT_SIGNING_KEY or ADMIN_SECRET environment variable is required');
}

/** Lazily obtain service_role client only when real credentials are configured. */
async function getAuditDb() {
  const forceDb =
    process.env.AG_FORCE_DB === '1' || process.env.TEST_DB_GUARD === '1';
  if (!forceDb && (process.env.VITEST || process.env.NODE_ENV === 'test')) return null;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;
  if (!key || key.includes('placeholder')) return null;
  try {
    const { createServiceClient } = await import('@/lib/supabase/server');
    return createServiceClient();
  } catch {
    return null;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __vaulthost_audit_logs: AuditLogEntry[] | undefined;
  // eslint-disable-next-line no-var
  var __vaulthost_last_log_hash: string | undefined;
}

const inMemoryAuditLogs: AuditLogEntry[] =
  globalThis.__vaulthost_audit_logs ?? (globalThis.__vaulthost_audit_logs = []);
let lastLogHash =
  globalThis.__vaulthost_last_log_hash ??
  (globalThis.__vaulthost_last_log_hash =
    '0000000000000000000000000000000000000000000000000000000000000000');

export interface CreateAuditLogParams {
  actor: ActionActor;
  clientIp?: string;
  intentId: string;
  targetService: TargetService;
  actionVerb: string;
  resourceUri: string;
  riskTier: RiskTier;
  diff?: {
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  };
  outcome: 'executed' | 'denied' | 'enqueued_approval' | 'confirmed' | 'rejected';
  approverId?: string;
}

/**
 * Calculates a SHA-256 HMAC signature linking the current log entry
 * to the previous log entry's hash, forming an immutable tamper-evident chain.
 */
function computeSignature(payload: string, previousHash: string): string {
  const hmac = crypto.createHmac('sha256', getAuditSecret());
  hmac.update(`${previousHash}:${payload}`);
  return hmac.digest('hex');
}

function parseResourceUri(uri: string): { resourceType: string; resourceId: string } {
  const [schemePart, rest] = uri.split('://');
  if (!rest) return { resourceType: 'unknown', resourceId: uri || 'unknown' };
  const [resourceType, ...idParts] = rest.split('/');
  return {
    resourceType: resourceType || schemePart || 'unknown',
    resourceId: idParts.join('/') || rest || 'unknown',
  };
}

/**
 * Records an immutable, cryptographically signed audit log entry.
 */
export async function recordAuditLog(params: CreateAuditLogParams): Promise<AuditLogEntry> {
  const logId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const clientIp = params.clientIp || params.actor.clientIp || '127.0.0.1';

  const entryPayload = JSON.stringify({
    logId,
    timestamp,
    actor: {
      id: params.actor.id,
      type: params.actor.type,
      tenantId: params.actor.tenantId,
      email: params.actor.email,
    },
    clientIp,
    intentId: params.intentId,
    targetService: params.targetService,
    actionVerb: params.actionVerb,
    resourceUri: params.resourceUri,
    riskTier: params.riskTier,
    outcome: params.outcome,
    approverId: params.approverId,
    diff: params.diff,
  });

  const previousHash = lastLogHash;
  const signature = computeSignature(entryPayload, previousHash);
  lastLogHash = signature;
  globalThis.__vaulthost_last_log_hash = signature;

  const entry: AuditLogEntry = {
    logId,
    timestamp,
    actor: params.actor,
    clientIp,
    intentId: params.intentId,
    targetService: params.targetService,
    actionVerb: params.actionVerb,
    resourceUri: params.resourceUri,
    riskTier: params.riskTier,
    diff: params.diff,
    outcome: params.outcome,
    approverId: params.approverId,
    signature,
  };

  // 1. Store in memory buffer
  inMemoryAuditLogs.unshift(entry);
  if (inMemoryAuditLogs.length > 1000) {
    inMemoryAuditLogs.pop();
  }

  // 2. Persist to PostgreSQL via service_role if configured
  const db = await getAuditDb();
  if (db) {
    try {
      const { resourceType, resourceId } = parseResourceUri(entry.resourceUri);
      const { error } = await db.from('action_gateway_audit_logs').insert([
        {
          id: entry.logId,
          log_id: entry.logId,
          intent_id: entry.intentId,
          timestamp: entry.timestamp,
          actor_id: entry.actor.id,
          actor_type: entry.actor.type,
          actor_role: entry.actor.roles?.[0] || 'member',
          tenant_id: entry.actor.tenantId,
          action_verb: entry.actionVerb,
          resource_type: resourceType,
          resource_id: resourceId,
          resource_uri: entry.resourceUri,
          target_service: entry.targetService,
          client_ip: entry.clientIp,
          risk_tier: entry.riskTier,
          outcome: entry.outcome,
          diff_preview: entry.diff || null,
          approver_staff_id: entry.approverId || null,
          hmac_signature: entry.signature,
          previous_log_hash: previousHash,
        },
      ]);

      if (error && error.code !== '42P01') {
        console.warn('[AuditLogger] Supabase persist warning:', error.message);
      }
    } catch (err) {
      console.debug('[AuditLogger] Falling back to in-memory store:', err);
    }
  }

  return entry;
}

export interface AuditLogFilter {
  tenantId?: string;
  actorId?: string;
  targetService?: TargetService;
  riskTier?: RiskTier;
  outcome?: string;
  limit?: number;
}

/**
 * Retrieves audit logs matching criteria (from database with fallback to in-memory store).
 */
export async function queryAuditLogs(filter: AuditLogFilter = {}): Promise<AuditLogEntry[]> {
  const limit = Math.min(Math.max(filter.limit || 50, 1), 500);
  const db = await getAuditDb();

  if (db) {
    try {
      let query = db
        .from('action_gateway_audit_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (filter.tenantId) query = query.eq('tenant_id', filter.tenantId);
      if (filter.actorId) query = query.eq('actor_id', filter.actorId);
      if (filter.targetService) query = query.eq('target_service', filter.targetService);
      if (filter.riskTier !== undefined) query = query.eq('risk_tier', filter.riskTier);
      if (filter.outcome) query = query.eq('outcome', filter.outcome);

      const { data, error } = await query;

      if (!error && data && data.length > 0) {
        return data.map((row: Record<string, any>) => ({
          logId: row.log_id || row.id,
          timestamp: row.timestamp,
          actor: {
            id: row.actor_id,
            type: row.actor_type,
            tenantId: row.tenant_id,
            roles: row.actor_role ? [row.actor_role] : [],
          },
          clientIp: row.client_ip || '127.0.0.1',
          intentId: row.intent_id,
          targetService: (row.target_service || 'iam') as TargetService,
          actionVerb: row.action_verb,
          resourceUri: row.resource_uri || `${row.resource_type}://${row.resource_id}`,
          riskTier: row.risk_tier as RiskTier,
          diff: row.diff_preview ?? undefined,
          outcome: row.outcome,
          approverId: row.approver_staff_id ?? undefined,
          signature: row.hmac_signature,
        }));
      }
    } catch {
      // Fallback to memory below
    }
  }

  return inMemoryAuditLogs
    .filter((log) => {
      if (filter.tenantId && log.actor.tenantId !== filter.tenantId) return false;
      if (filter.actorId && log.actor.id !== filter.actorId) return false;
      if (filter.targetService && log.targetService !== filter.targetService) return false;
      if (filter.riskTier !== undefined && log.riskTier !== filter.riskTier) return false;
      if (filter.outcome && log.outcome !== filter.outcome) return false;
      return true;
    })
    .slice(0, limit);
}
