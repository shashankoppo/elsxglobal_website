/**
 * Action Gateway executor registry — replaces stub dispatchServiceHandler.
 */

import type { ActionIntent, RiskTier } from '@/lib/action-gateway/types';
import { DomainError, ScopeDeniedError, SpendCapExceededError } from '@/lib/modules/errors';
import { connectorSupports, getConnector } from '@/lib/modules/connectors';

export type IntentHandler = (intent: ActionIntent) => Promise<unknown>;

const handlers = new Map<string, IntentHandler>();

function keyFor(intent: ActionIntent): string {
  return `${intent.targetService}:${intent.actionVerb}`;
}

export function registerIntentHandler(service: string, verb: string, handler: IntentHandler): void {
  handlers.set(`${service}:${verb}`, handler);
}

function asRiskTier(n: number): RiskTier {
  if (n >= 3) return 3;
  if (n === 2) return 2;
  if (n === 1) return 1;
  return 0;
}

/** Tier escalation thresholds (paise). Admin can override via env. */
export function escalateTierForValue(intent: ActionIntent, baseTier: RiskTier): RiskTier {
  const destructive = /terminate|wipe|delete|destroy|refund/i.test(intent.actionVerb);
  if (destructive) return asRiskTier(Math.max(baseTier, 3));

  const amount = Number(
    (intent.parameters as Record<string, unknown> | undefined)?.amount_paise ??
      (intent.parameters as Record<string, unknown> | undefined)?.total_paise ??
      0
  );
  const tier2 = Number(process.env.ACTION_GATEWAY_TIER2_PAISE || 5000000); // ₹50,000
  const tier3 = Number(process.env.ACTION_GATEWAY_TIER3_PAISE || 25000000); // ₹2,50,000
  if (amount >= tier3) return asRiskTier(Math.max(baseTier, 3));
  if (amount >= tier2) return asRiskTier(Math.max(baseTier, 2));
  return baseTier;
}

export function assertConnectorCapability(connectorId: string, capability: Parameters<typeof connectorSupports>[1]) {
  const c = getConnector(connectorId);
  if (!c) throw new DomainError('connector_unsupported', `Unknown connector ${connectorId}`, 400);
  if (c.status === 'later' || c.status === 'partner') {
    throw new DomainError('connector_unsupported', `Connector ${connectorId} is not available (${c.status})`, 501);
  }
  if (!connectorSupports(connectorId, capability)) {
    throw new DomainError('connector_unsupported', `Connector ${connectorId} does not support ${capability}`, 400);
  }
}

export function assertApiKeyScope(scopes: string[] | null | undefined, required: string): void {
  const list = scopes || [];
  if (list.includes('*') || list.includes('reseller:*') || list.includes(required)) return;
  if (required.startsWith('reseller.') && list.includes('reseller:write')) return;
  if (required.endsWith('.read') && (list.includes('read') || list.includes('reseller:read'))) return;
  throw new ScopeDeniedError(`Missing scope ${required}`);
}

export function assertSpendCap(opts: {
  maxOrderPaise?: number | null;
  dailyCapPaise?: number | null;
  dailyUsedPaise?: number | null;
  orderPaise: number;
}): void {
  if (opts.maxOrderPaise != null && opts.orderPaise > opts.maxOrderPaise) {
    throw new SpendCapExceededError('Order exceeds API key max_order_paise');
  }
  if (opts.dailyCapPaise != null) {
    const used = Number(opts.dailyUsedPaise || 0);
    if (used + opts.orderPaise > opts.dailyCapPaise) {
      throw new SpendCapExceededError('API key daily_spend_cap_paise would be exceeded');
    }
  }
}

async function defaultResellerExport(intent: ActionIntent) {
  return {
    success: true,
    action: 'reseller.report.export',
    resource: intent.resourceUri,
    note: 'Export handled by HTTP route; gateway acknowledged intent',
  };
}

async function defaultResellerInvite(intent: ActionIntent) {
  return {
    success: true,
    action: 'reseller.customer.invite',
    email: (intent.parameters as Record<string, unknown> | undefined)?.email,
    acknowledged: true,
  };
}

// Built-in acknowledgements — HTTP routes perform side effects after approval.
registerIntentHandler('reseller', 'report.export', defaultResellerExport);
registerIntentHandler('reseller', 'customer.invite', defaultResellerInvite);
registerIntentHandler('reseller', 'order.create', async (intent) => ({
  success: true,
  action: 'reseller.order.create',
  parameters: intent.parameters,
  note: 'Commercial create is POST /api/v1/reseller action=order_create (real hosting_orders + reseller_id)',
}));

async function powerViaEngine(intent: ActionIntent, command: 'restart' | 'suspend' | 'terminate' | 'snapshot') {
  const params = (intent.parameters || {}) as Record<string, unknown>;
  const serviceId = String(params.service_id || params.serviceId || intent.resourceUri.match(/[0-9a-f-]{36}/i)?.[0] || '');
  if (!serviceId) throw new DomainError('validation', 'service_id required for power ops', 400);
  const { ProvisioningEngine } = await import('@/lib/provisioning/ProvisioningEngine');
  if (command === 'restart') await ProvisioningEngine.restartService(serviceId);
  else if (command === 'suspend') await ProvisioningEngine.suspendService(serviceId);
  else if (command === 'terminate') await ProvisioningEngine.terminateService(serviceId);
  else if (command === 'snapshot') {
    await ProvisioningEngine.snapshotService(serviceId, String(params.snapshot_name || `ag_${Date.now()}`));
  }
  return { success: true, command, serviceId, via: 'ProvisioningEngine' };
}

/** Tier-0 read — describe/get surface for AG risk-tier tests and MCP introspection. */
registerIntentHandler('compute', 'describe', async (intent) => ({
  success: true,
  action: 'compute.describe',
  resourceUri: intent.resourceUri,
  parameters: intent.parameters,
  note: 'Read-only describe; no hypervisor mutation',
}));
registerIntentHandler('compute', 'get', async (intent) => ({
  success: true,
  action: 'compute.get',
  resourceUri: intent.resourceUri,
  parameters: intent.parameters,
  note: 'Read-only get; no hypervisor mutation',
}));

registerIntentHandler('compute', 'restart', (i) => powerViaEngine(i, 'restart'));
registerIntentHandler('compute', 'suspend', (i) => powerViaEngine(i, 'suspend'));
registerIntentHandler('compute', 'terminate', (i) => powerViaEngine(i, 'terminate'));
registerIntentHandler('compute', 'snapshot', (i) => powerViaEngine(i, 'snapshot'));

/** AI gateway chat — AG audits; LiteLLM runs in /api/cloud/ai-gateway after executed. */
async function aiGatewayPassthrough(intent: ActionIntent) {
  return {
    success: true,
    action: `ai_gateway.${intent.actionVerb}`,
    resourceUri: intent.resourceUri,
    executeInRoute: true,
    note: 'Inference executed by AI gateway route after entitlement check',
  };
}
registerIntentHandler('ai_gateway', 'chat', aiGatewayPassthrough);
registerIntentHandler('ai_gateway', 'completion', aiGatewayPassthrough);
registerIntentHandler('ai_gateway', 'test_prompt', aiGatewayPassthrough);

/** Multi-agent mesh via MCP `vaulthost_agent_run` — nested MCP tools disabled. */
registerIntentHandler('ai_gateway', 'agent_run', async (intent) => {
  const params = (intent.parameters || {}) as Record<string, unknown>;
  const message = String(params.message || '').trim();
  if (!message) {
    throw new DomainError('validation', 'message is required for agent_run', 400);
  }

  const rawPersona = String(params.persona || 'portal').toLowerCase();
  const persona =
    rawPersona === 'admin' || rawPersona === 'marketing' || rawPersona === 'portal'
      ? rawPersona
      : 'portal';

  const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
  const { runAgentTurn } = await import('@/lib/ai/agents/runtime');
  const crypto = await import('crypto');

  let supabaseAdmin;
  try {
    supabaseAdmin = getServiceRoleClient();
  } catch {
    throw new DomainError('validation', 'Assistant backend is not configured', 503);
  }

  const turn = await runAgentTurn({
    persona,
    userMessage: message.slice(0, 4000),
    history: [],
    model: typeof params.model === 'string' ? params.model : undefined,
    sessionId: typeof params.sessionId === 'string' ? params.sessionId : null,
    enableMcp: false,
    ctx: {
      persona,
      userId: intent.actor.tenantId || intent.actor.id || null,
      email: null,
      isAdmin: persona === 'admin',
      supabaseAdmin,
      supabaseUser: null,
      requestId: crypto.randomUUID(),
    },
  });

  return {
    success: true,
    action: 'ai_gateway.agent_run',
    resourceUri: intent.resourceUri,
    agentId: turn.agentId,
    reply: turn.reply,
    toolsUsed: turn.toolsUsed,
    model: turn.model,
    providerLive: turn.providerLive,
    sessionId: turn.sessionId,
    plan: turn.plan,
    groundedSources: turn.groundedSources,
    requestId: turn.requestId,
  };
});

async function ensureMcpReadHandlers(): Promise<void> {
  const { registerMcpReadHandlers } = await import('@/lib/ai/agents/mcp-read-handlers');
  registerMcpReadHandlers(registerIntentHandler);
}

export async function dispatchRegisteredHandler(intent: ActionIntent): Promise<unknown> {
  await ensureMcpReadHandlers();
  const handler = handlers.get(keyFor(intent));
  if (handler) return handler(intent);

  // Fail closed — never soft-ack unknown verbs as successful mutations.
  const connectorHint = String((intent.parameters as Record<string, unknown> | undefined)?.connector || '');
  if (connectorHint) {
    const verb = intent.actionVerb.toLowerCase();
    if (verb.includes('resize')) assertConnectorCapability(connectorHint, 'supportsResize');
    if (verb.includes('snapshot')) assertConnectorCapability(connectorHint, 'supportsSnapshots');
    if (verb.includes('console')) assertConnectorCapability(connectorHint, 'supportsConsole');
  }

  throw new DomainError(
    'handler_unregistered',
    `No registered handler for ${intent.targetService}:${intent.actionVerb}. Refusing soft-ack.`,
    501
  );
}
