/**
 * @module lib/action-gateway/gateway.ts
 *
 * Action Gateway Orchestrator — ELSxGlobal / VaultHost
 * ═════════════════════════════════════════════════════
 *
 * Risk-tiered execution control plane for all infrastructure mutations
 * (human users and AI agents via MCP).
 *
 * PERSISTENCE (Write-Through: Memory + PostgreSQL)
 * -------------------------------------------------
 * - Confirmation tokens (Tier 1)   -> `action_gateway_confirmation_tokens`
 * - Step-up challenges (Tier 2)    -> `action_gateway_step_up_challenges`
 * - Staff approval queue (Tier 3)  -> `action_gateway_pending_approvals`
 *
 * Reads check memory first then PostgreSQL (so pending approvals survive
 * container restarts/deployments). When DB env vars are absent (e.g. unit tests),
 * operations transparently use the process-memory store without errors.
 */

import crypto from 'crypto';
import {
  ActionIntent,
  ActionExecutionResult,
  ApprovalRequest,
  DiffPreview,
  StepUpAuthChallenge,
  ActionActor,
} from './types';
import { validateActionIntent } from './validator';
import { classifyRisk, TenantPolicyOverride } from './risk-classifier';
import { recordAuditLog } from './audit-logger';
import { isTier1AutoExecute } from './tier1-auto';

declare global {
  // eslint-disable-next-line no-var
  var __vaulthost_pending_approvals: Map<string, ApprovalRequest> | undefined;
  // eslint-disable-next-line no-var
  var __vaulthost_confirmation_tokens: Map<string, { intentId: string; expiresAt: number; diff: DiffPreview }> | undefined;
  // eslint-disable-next-line no-var
  var __vaulthost_step_up_challenges: Map<string, { intentId: string; actorId: string; expiresAt: number }> | undefined;
}

const pendingApprovals: Map<string, ApprovalRequest> =
  globalThis.__vaulthost_pending_approvals ?? (globalThis.__vaulthost_pending_approvals = new Map());
const confirmationTokens: Map<string, { intentId: string; expiresAt: number; diff: DiffPreview }> =
  globalThis.__vaulthost_confirmation_tokens ?? (globalThis.__vaulthost_confirmation_tokens = new Map());
const stepUpChallenges: Map<string, { intentId: string; actorId: string; expiresAt: number }> =
  globalThis.__vaulthost_step_up_challenges ?? (globalThis.__vaulthost_step_up_challenges = new Map());

async function getGatewayDb() {
  // Memory fallback for unit tests unless AG_FORCE_DB=1 or TEST_DB_GUARD=1 (harness).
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

function timingSafeMatch(provided: string, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  try {
    const bufA = Buffer.from(provided, 'utf8');
    const bufB = Buffer.from(expected, 'utf8');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

// ─── Persistence Helpers ──────────────────────────────────────────────────────

async function saveConfirmationToken(
  token: string,
  entry: { intentId: string; expiresAt: number; diff: DiffPreview }
): Promise<void> {
  confirmationTokens.set(token, entry);
  const db = await getGatewayDb();
  if (!db) return;
  try {
    await db.from('action_gateway_confirmation_tokens').upsert({
      token,
      intent_id: entry.intentId,
      diff_preview: entry.diff,
      expires_at: new Date(entry.expiresAt).toISOString(),
    });
  } catch {
    // Non-fatal: in-memory copy already stored
  }
}

async function consumeConfirmationToken(
  token: string,
  intentId: string
): Promise<{ intentId: string; expiresAt: number; diff: DiffPreview } | null> {
  const mem = confirmationTokens.get(token);
  if (mem) {
    if (mem.intentId !== intentId || Date.now() > mem.expiresAt) return null;
    confirmationTokens.delete(token);
  }

  const db = await getGatewayDb();
  if (!db) return mem ?? null;

  try {
    const { data, error } = await db
      .from('action_gateway_confirmation_tokens')
      .select('*')
      .eq('token', token)
      .is('used_at', null)
      .maybeSingle();

    if (!error && data) {
      const expiresAt = new Date(data.expires_at).getTime();
      if (data.intent_id !== intentId || Date.now() > expiresAt) return null;
      await db
        .from('action_gateway_confirmation_tokens')
        .update({ used_at: new Date().toISOString() })
        .eq('token', token);
      return {
        intentId: data.intent_id,
        expiresAt,
        diff: data.diff_preview as DiffPreview,
      };
    }
  } catch {
    // Fall back to in-memory result if present
  }
  return mem ?? null;
}

async function saveStepUpChallenge(
  token: string,
  entry: { intentId: string; actorId: string; expiresAt: number }
): Promise<void> {
  stepUpChallenges.set(token, entry);
  const db = await getGatewayDb();
  if (!db) return;
  try {
    await db.from('action_gateway_step_up_challenges').upsert({
      token,
      intent_id: entry.intentId,
      actor_id: entry.actorId,
      expires_at: new Date(entry.expiresAt).toISOString(),
    });
  } catch {
    // Non-fatal
  }
}

async function savePendingApproval(req: ApprovalRequest): Promise<void> {
  pendingApprovals.set(req.requestId, req);
  const db = await getGatewayDb();
  if (!db) return;
  try {
    await db.from('action_gateway_pending_approvals').upsert(
      {
        request_id: req.requestId,
        intent_id: req.intent.intentId,
        intent_json: req.intent,
        risk_tier: req.riskTier,
        actor_id: req.intent.actor.id,
        tenant_id: req.intent.actor.tenantId,
        action_verb: req.intent.actionVerb,
        resource_uri: req.intent.resourceUri,
        diff_preview: req.diff,
        status: req.status,
      },
      { onConflict: 'request_id' }
    );
  } catch {
    // Non-fatal
  }
}

function mapDbRowToApprovalRequest(row: Record<string, any>): ApprovalRequest {
  return {
    requestId: row.request_id,
    intent: row.intent_json as ActionIntent,
    riskTier: 3,
    status:
      row.status === 'pending'
        ? 'pending_staff_approval'
        : row.status === 'timed_out' || row.status === 'cancelled'
          ? 'expired'
          : (row.status as ApprovalRequest['status']),
    diff: row.diff_preview as DiffPreview,
    requestedAt: row.created_at,
    approver1Id: row.approver1_id ?? undefined,
    approver1At: row.approver1_at ?? undefined,
    approver2Id: row.approver2_id ?? undefined,
    approver2At: row.approver2_at ?? undefined,
    approvedBy: row.approver1_id ?? undefined,
    approvedAt: row.approver1_at ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
  };
}

export interface GatewayExecutionOptions {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  approverStaffId?: string;
  staff2FaToken?: string;
  /** Set only after two distinct Tier 3 staff approvals are recorded. */
  dualControlSatisfied?: boolean;
  tenantPolicyOverrides?: TenantPolicyOverride[];
}

/**
 * Main Entry Point: Action Gateway Orchestrator
 * Validates, classifies, controls, and executes all system mutations.
 */
export async function processActionIntent(
  intent: ActionIntent,
  options: GatewayExecutionOptions = {}
): Promise<ActionExecutionResult> {
  const timestamp = new Date().toISOString();

  // 1. Structural & Policy Validation
  const isExecutionPhase = Boolean(
    options.approverStaffId || options.confirmationToken || options.stepUpAuthToken
  );
  const validation = validateActionIntent(intent, { skipIdempotencyCheck: isExecutionPhase });
  if (!validation.valid) {
    const auditLog = await recordAuditLog({
      actor: intent.actor,
      clientIp: intent.actor.clientIp,
      intentId: intent.intentId || 'invalid-intent',
      targetService: intent.targetService || 'iam',
      actionVerb: intent.actionVerb || 'unknown',
      resourceUri: intent.resourceUri || 'unknown',
      riskTier: 0,
      outcome: 'denied',
    });

    return {
      status: 'rejected',
      intentId: intent.intentId,
      riskTier: 0,
      auditLogId: auditLog.logId,
      timestamp,
      message: `Validation failed: ${validation.errors.join('; ')}`,
    };
  }

  // 2. Risk Classification (+ value/destructive escalation for reseller/agent spends)
  const classification = classifyRisk(intent, options.tenantPolicyOverrides);
  const { escalateTierForValue } = await import('@/lib/modules/intelligence/handlerRegistry');
  const tier = escalateTierForValue(intent, classification.riskTier);

  // TIER 0: Read-Only / Observability
  if (tier === 0) {
    const executionOutput = await dispatchServiceHandler(intent);
    const auditLog = await recordAuditLog({
      actor: intent.actor,
      clientIp: intent.actor.clientIp,
      intentId: intent.intentId,
      targetService: intent.targetService,
      actionVerb: intent.actionVerb,
      resourceUri: intent.resourceUri,
      riskTier: 0,
      outcome: 'executed',
    });

    return {
      status: 'executed',
      intentId: intent.intentId,
      riskTier: 0,
      auditLogId: auditLog.logId,
      executionOutput,
      timestamp,
      message: `Tier 0 read query completed successfully (${classification.reason})`,
    };
  }

  // TIER 1: Low-Mutation (Diff Preview & User Confirmation)
  if (tier === 1) {
    if (isTier1AutoExecute(intent.targetService, intent.actionVerb)) {
      const executionOutput = await dispatchServiceHandler(intent);
      const auditLog = await recordAuditLog({
        actor: intent.actor,
        clientIp: intent.actor.clientIp,
        intentId: intent.intentId,
        targetService: intent.targetService,
        actionVerb: intent.actionVerb,
        resourceUri: intent.resourceUri,
        riskTier: 1,
        outcome: 'executed',
      });

      return {
        status: 'executed',
        intentId: intent.intentId,
        riskTier: 1,
        executionOutput,
        auditLogId: auditLog.logId,
        timestamp,
        message: 'Tier 1 customer write auto-approved and audit-logged.',
      };
    }

    if (options.confirmationToken) {
      const tokenData = await consumeConfirmationToken(options.confirmationToken, intent.intentId);
      if (!tokenData) {
        return {
          status: 'rejected',
          intentId: intent.intentId,
          riskTier: 1,
          auditLogId: '',
          timestamp,
          message: 'Invalid or expired confirmation token. Please re-preview the changes.',
        };
      }

      const executionOutput = await dispatchServiceHandler(intent);
      const auditLog = await recordAuditLog({
        actor: intent.actor,
        clientIp: intent.actor.clientIp,
        intentId: intent.intentId,
        targetService: intent.targetService,
        actionVerb: intent.actionVerb,
        resourceUri: intent.resourceUri,
        riskTier: 1,
        diff: {
          before: tokenData.diff.beforeState,
          after: tokenData.diff.afterState,
        },
        outcome: 'confirmed',
      });

      return {
        status: 'executed',
        intentId: intent.intentId,
        riskTier: 1,
        diffPreview: tokenData.diff,
        executionOutput,
        auditLogId: auditLog.logId,
        timestamp,
        message: 'Tier 1 mutation confirmed and executed successfully.',
      };
    }

    const diff = await generateDiffPreview(intent);
    await saveConfirmationToken(diff.confirmationToken, {
      intentId: intent.intentId,
      expiresAt: Date.now() + 15 * 60 * 1000,
      diff,
    });

    return {
      status: 'require_confirmation',
      intentId: intent.intentId,
      riskTier: 1,
      diffPreview: diff,
      auditLogId: '',
      timestamp,
      message: `Tier 1 action requires preview confirmation: ${classification.reason}`,
    };
  }

  // TIER 2: High-Mutation / Scaling / Deployment (Step-Up 2FA Challenge)
  if (tier === 2) {
    if (options.stepUpAuthToken) {
      const isTokenValid = await verifyStepUpAuth(intent.actor.id, options.stepUpAuthToken);
      if (!isTokenValid) {
        return {
          status: 'rejected',
          intentId: intent.intentId,
          riskTier: 2,
          auditLogId: '',
          timestamp,
          message: 'Step-up authentication failed or token expired.',
        };
      }

      const executionOutput = await dispatchServiceHandler(intent);
      const auditLog = await recordAuditLog({
        actor: intent.actor,
        clientIp: intent.actor.clientIp,
        intentId: intent.intentId,
        targetService: intent.targetService,
        actionVerb: intent.actionVerb,
        resourceUri: intent.resourceUri,
        riskTier: 2,
        outcome: 'executed',
      });

      return {
        status: 'executed',
        intentId: intent.intentId,
        riskTier: 2,
        executionOutput,
        auditLogId: auditLog.logId,
        timestamp,
        message: 'Tier 2 action authenticated and deployed successfully.',
      };
    }

    const challenge: StepUpAuthChallenge = {
      challengeId: `chal_${crypto.randomUUID()}`,
      challengeType: 'totp_2fa',
      targetAction: intent.actionVerb,
      resourceUri: intent.resourceUri,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    };

    await saveStepUpChallenge(challenge.challengeId, {
      intentId: intent.intentId,
      actorId: intent.actor.id,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    return {
      status: 'require_step_up_auth',
      intentId: intent.intentId,
      riskTier: 2,
      stepUpChallenge: challenge,
      auditLogId: '',
      timestamp,
      message: `Tier 2 mutation requires step-up 2FA/reauthentication: ${classification.reason}`,
    };
  }

  // TIER 3: Destructive / Teardown / High Blast Radius (Human Staff Dual-Auth)
  if (tier === 3) {
    if (options.approverStaffId && options.staff2FaToken && options.dualControlSatisfied) {
      const isStaffValid = verifyStaffAuthorization(options.approverStaffId, options.staff2FaToken);
      if (!isStaffValid) {
        return {
          status: 'rejected',
          intentId: intent.intentId,
          riskTier: 3,
          auditLogId: '',
          timestamp,
          message: 'Staff authorization or second factor invalid.',
        };
      }

      const executionOutput = await dispatchServiceHandler(intent);
      const auditLog = await recordAuditLog({
        actor: intent.actor,
        clientIp: intent.actor.clientIp,
        intentId: intent.intentId,
        targetService: intent.targetService,
        actionVerb: intent.actionVerb,
        resourceUri: intent.resourceUri,
        riskTier: 3,
        outcome: 'executed',
        approverId: options.approverStaffId,
      });

      return {
        status: 'executed',
        intentId: intent.intentId,
        riskTier: 3,
        executionOutput,
        auditLogId: auditLog.logId,
        timestamp,
        message: `Tier 3 action dual-approved (second signer [${options.approverStaffId}]) and executed.`,
      };
    }

    const diff = await generateDiffPreview(intent);
    const requestId = `req_${crypto.randomUUID()}`;
    const approvalRequest: ApprovalRequest = {
      requestId,
      intent,
      riskTier: 3,
      status: 'pending_staff_approval',
      diff,
      requestedAt: timestamp,
    };

    await savePendingApproval(approvalRequest);

    const auditLog = await recordAuditLog({
      actor: intent.actor,
      clientIp: intent.actor.clientIp,
      intentId: intent.intentId,
      targetService: intent.targetService,
      actionVerb: intent.actionVerb,
      resourceUri: intent.resourceUri,
      riskTier: 3,
      outcome: 'enqueued_approval',
    });

    return {
      status: 'enqueued_for_approval',
      intentId: intent.intentId,
      riskTier: 3,
      approvalRequestId: requestId,
      diffPreview: diff,
      auditLogId: auditLog.logId,
      timestamp,
      message: `Tier 3 destructive action enqueued for human staff review: ${classification.reason}`,
    };
  }

  return {
    status: 'rejected',
    intentId: intent.intentId,
    riskTier: tier,
    auditLogId: '',
    timestamp,
    message: 'Unhandled risk classification tier',
  };
}

/**
 * Fetches all pending Tier 3 approval requests, reading PostgreSQL first
 * so the queue survives container restarts, merged with in-memory items.
 */
export async function getPendingApprovals(tenantId?: string): Promise<ApprovalRequest[]> {
  const db = await getGatewayDb();
  if (db) {
    try {
      try { await db.rpc('expire_pending_approvals'); } catch { /* ignore if RPC not yet deployed */ }
      let query = db
        .from('action_gateway_pending_approvals')
        .select('*')
        .in('status', ['pending', 'pending_staff_approval'])
        .order('created_at', { ascending: false });

      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data, error } = await query;

      if (!error && data) {
        const mapped = data.map(mapDbRowToApprovalRequest);
        for (const r of mapped) {
          pendingApprovals.set(r.requestId, r);
        }
        return mapped;
      }
    } catch {
      // Fallback to memory below
    }
  }

  const requests = Array.from(pendingApprovals.values()).filter(
    (req) => req.status === 'pending_staff_approval'
  );
  return tenantId ? requests.filter((req) => req.intent.actor.tenantId === tenantId) : requests;
}

export async function getApprovalHistory(tenantId?: string): Promise<ApprovalRequest[]> {
  const db = await getGatewayDb();
  if (db) {
    try {
      let query = db
        .from('action_gateway_pending_approvals')
        .select('*')
        .in('status', ['approved', 'rejected', 'timed_out', 'cancelled'])
        .order('created_at', { ascending: false })
        .limit(100);
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data, error } = await query;
      if (!error && data) return data.map(mapDbRowToApprovalRequest);
    } catch {
      /* memory fallback below */
    }
  }
  const requests = Array.from(pendingApprovals.values()).filter((req) => req.status !== 'pending_staff_approval');
  return tenantId ? requests.filter((req) => req.intent.actor.tenantId === tenantId) : requests;
}

async function getApprovalById(requestId: string): Promise<ApprovalRequest | undefined> {
  const mem = pendingApprovals.get(requestId);
  if (mem) return mem;

  const db = await getGatewayDb();
  if (!db) return undefined;
  try {
    const { data, error } = await db
      .from('action_gateway_pending_approvals')
      .select('*')
      .eq('request_id', requestId)
      .maybeSingle();
    if (!error && data) {
      const mapped = mapDbRowToApprovalRequest(data);
      pendingApprovals.set(requestId, mapped);
      return mapped;
    }
  } catch {
    // Ignore
  }
  return undefined;
}

/**
 * Staff Action: Tier 3 dual-control — two distinct staff approvers required before execute.
 * First approval records approver1 only. Second distinct staff triggers execution.
 * Staff step-up is ADMIN_SECRET / ACTION_GATEWAY_SECRET equality (not TOTP) — see RUNBOOK-003.
 */
export async function approveStaffRequest(
  requestId: string,
  staffActor: ActionActor,
  staff2FaToken: string
): Promise<ActionExecutionResult> {
  const timestamp = new Date().toISOString();
  const request = await getApprovalById(requestId);
  if (!request) {
    throw new Error(`Approval request '${requestId}' not found`);
  }

  if (request.status !== 'pending_staff_approval') {
    throw new Error(`Request '${requestId}' is already ${request.status}`);
  }

  if (!verifyStaffAuthorization(staffActor.id, staff2FaToken)) {
    throw new Error('Staff authorization or second factor invalid');
  }

  const db = await getGatewayDb();

  // First signer
  if (!request.approver1Id) {
    request.approver1Id = staffActor.id;
    request.approver1At = timestamp;
    request.approvedBy = staffActor.id;
    request.approvedAt = timestamp;
    pendingApprovals.set(requestId, request);
    if (db) {
      await db
        .from('action_gateway_pending_approvals')
        .update({
          approver1_id: staffActor.id,
          approver1_at: timestamp,
        })
        .eq('request_id', requestId);
    }
    return {
      status: 'enqueued_for_approval',
      intentId: request.intent.intentId,
      riskTier: 3,
      approvalRequestId: requestId,
      diffPreview: request.diff,
      auditLogId: '',
      timestamp,
      message: `First approval recorded by [${staffActor.id}]. A second distinct staff approver is required before execute.`,
    };
  }

  // Same person cannot be both signers
  if (request.approver1Id === staffActor.id) {
    throw new Error('Tier 3 dual-control requires a second distinct staff approver');
  }

  // Second signer → execute
  request.approver2Id = staffActor.id;
  request.approver2At = timestamp;
  pendingApprovals.set(requestId, request);

  const result = await processActionIntent(request.intent, {
    approverStaffId: staffActor.id,
    staff2FaToken,
    dualControlSatisfied: true,
  });

  if (result.status === 'executed') {
    request.status = 'approved';
    if (db) {
      await db
        .from('action_gateway_pending_approvals')
        .update({
          status: 'approved',
          approver1_id: request.approver1Id,
          approver1_at: request.approver1At,
          approver2_id: staffActor.id,
          approver2_at: timestamp,
        })
        .eq('request_id', requestId);
    }
  }

  return result;
}

/**
 * Staff Action: Rejects a pending Tier 3 request with constructive feedback.
 */
export async function rejectStaffRequest(
  requestId: string,
  staffActor: ActionActor,
  rejectionReason: string
): Promise<ApprovalRequest> {
  const request = await getApprovalById(requestId);
  if (!request) {
    throw new Error(`Approval request '${requestId}' not found`);
  }

  request.status = 'rejected';
  request.rejectionReason = rejectionReason;
  const rejectedAt = new Date().toISOString();

  const db = await getGatewayDb();
  if (db) {
    await db
      .from('action_gateway_pending_approvals')
      .update({
        status: 'rejected',
        rejected_by: staffActor.id,
        rejected_at: rejectedAt,
        rejection_reason: rejectionReason,
      })
      .eq('request_id', requestId);
  }

  await recordAuditLog({
    actor: request.intent.actor,
    clientIp: request.intent.actor.clientIp,
    intentId: request.intent.intentId,
    targetService: request.intent.targetService,
    actionVerb: request.intent.actionVerb,
    resourceUri: request.intent.resourceUri,
    riskTier: 3,
    outcome: 'rejected',
    approverId: staffActor.id,
  });

  return request;
}

/**
 * Generates before/after state diff preview for Tier 1/3 mutations.
 * Reads live resource rows when possible — never invents telemetry placeholders.
 */
async function generateDiffPreview(intent: ActionIntent): Promise<DiffPreview> {
  const confirmationToken = `conf_${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const params = (intent.parameters || {}) as Record<string, unknown>;
  const deltaKeys = Object.keys(params);

  let beforeState: Record<string, unknown> | null = null;
  const uuidMatch = intent.resourceUri.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );

  const db = await getGatewayDb();
  if (db && uuidMatch) {
    const id = uuidMatch[0];
    const tables = ['hosting_services', 'hosting_orders', 'cloud_containers', 'cloud_databases'] as const;
    for (const table of tables) {
      try {
        const { data, error } = await db.from(table).select('*').eq('id', id).maybeSingle();
        if (!error && data) {
          beforeState = data as Record<string, unknown>;
          break;
        }
      } catch {
        /* try next table */
      }
    }
  }

  const afterState: Record<string, unknown> | null =
    beforeState || deltaKeys.length
      ? {
          ...(beforeState || { resourceUri: intent.resourceUri, note: 'no_prior_row' }),
          ...params,
          lastActionVerb: intent.actionVerb,
          proposedAt: new Date().toISOString(),
        }
      : null;

  const deltaSummary = beforeState
    ? `Proposed ${intent.actionVerb} on ${intent.resourceUri}${deltaKeys.length ? ` altering: [${deltaKeys.join(', ')}]` : ''}`
    : `No live row found for ${intent.resourceUri}; preview shows intended parameters only (not fabricated resource state).`;

  return {
    resourceUri: intent.resourceUri,
    beforeState,
    afterState,
    deltaSummary,
    confirmationToken,
    expiresAt,
  };
}

/**
 * Verifies step-up 2FA challenge token or administrative step-up credential.
 */
async function verifyStepUpAuth(actorId: string, token: string): Promise<boolean> {
  if (!token || !actorId) return false;

  // 1. Check in-memory active challenge
  const challenge = stepUpChallenges.get(token);
  if (challenge) {
    if (challenge.actorId === actorId && Date.now() <= challenge.expiresAt) {
      stepUpChallenges.delete(token);
      return true;
    }
    return false;
  }

  // 2. Check PostgreSQL persisted challenge
  const db = await getGatewayDb();
  if (db) {
    try {
      const { data, error } = await db
        .from('action_gateway_step_up_challenges')
        .select('*')
        .eq('token', token)
        .is('verified_at', null)
        .maybeSingle();

      if (!error && data) {
        const valid =
          data.actor_id === actorId && Date.now() <= new Date(data.expires_at).getTime();
        if (valid) {
          await db
            .from('action_gateway_step_up_challenges')
            .update({ verified_at: new Date().toISOString() })
            .eq('token', token);
          return true;
        }
        return false;
      }
    } catch {
      // Ignore and check secret fallback below
    }
  }

  // 3. Check timing-safe admin / gateway secret override
  return (
    timingSafeMatch(token, process.env.ADMIN_SECRET) ||
    timingSafeMatch(token, process.env.ACTION_GATEWAY_SECRET)
  );
}

/**
 * Verifies staff member authorization and second-factor approval.
 * NEVER falls back to SUPABASE_SERVICE_ROLE_KEY.
 */
function verifyStaffAuthorization(staffId: string, staffToken: string): boolean {
  if (!staffId || !staffToken) return false;
  return (
    timingSafeMatch(staffToken, process.env.ADMIN_SECRET) ||
    timingSafeMatch(staffToken, process.env.ACTION_GATEWAY_SECRET)
  );
}

/**
 * Internal Service Dispatcher — registry-backed (ADR-001 + plan v1.2).
 */
async function dispatchServiceHandler(intent: ActionIntent): Promise<unknown> {
  const { dispatchRegisteredHandler } = await import('@/lib/modules/intelligence/handlerRegistry');
  return dispatchRegisteredHandler(intent);
}
