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

/** HTTP desk routes persist after Action Gateway approval. */
async function routePersists(intent: ActionIntent) {
  return {
    success: true,
    action: `${intent.targetService}.${intent.actionVerb}`,
    resourceUri: intent.resourceUri,
    executeInRoute: true,
    note: 'Desk route persists the mutation after gateway approval',
  };
}

function canPersistComputeDeletes(): boolean {
  if (process.env.VITEST && process.env.TEST_DB_GUARD !== '1') return false;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || '';
  if (!key || key.includes('placeholder') || key.includes('test-stub')) return false;
  return true;
}

function actorOwnsRow(intent: ActionIntent, ownerId: string | null | undefined): boolean {
  const owner = String(ownerId || '');
  if (!owner) return false;
  return owner === intent.actor.id || owner === intent.actor.tenantId;
}

/**
 * Tier 3 staff dual-control executes the registered handler, not the HTTP desk route.
 * Pages/Workers deletes therefore persist here after approval. Create/deploy stay route-persisted.
 */
async function persistComputeDelete(intent: ActionIntent) {
  const ack = await routePersists(intent);
  if (!canPersistComputeDeletes()) return ack;

  const { createServiceClient } = await import('@/lib/supabase/server');
  const admin = createServiceClient();
  const params = (intent.parameters || {}) as Record<string, unknown>;
  const uri = String(intent.resourceUri || '');

  if (intent.actionVerb === 'delete_worker' || (intent.actionVerb === 'delete' && uri.includes('workers'))) {
    const workerId = String(params.id || params.workerId || '');
    const name = String(params.name || uri.split('/').filter(Boolean).pop() || '');
    let query = admin.from('cloud_workers').select('id, tenant_id, name');
    query = workerId ? query.eq('id', workerId) : query.eq('name', name);
    const { data, error } = await query.maybeSingle();
    if (error) throw new DomainError('unavailable', 'The worker record could not be read for delete.', 503);
    if (!data) return { ...ack, persisted: true, alreadyGone: true };
    if (!actorOwnsRow(intent, data.tenant_id)) {
      throw new DomainError('forbidden', 'This worker delete is not on the actor tenant.', 403);
    }
    const { error: deleteError } = await admin.from('cloud_workers').delete().eq('id', data.id).eq('tenant_id', data.tenant_id);
    if (deleteError) throw new DomainError('unavailable', 'The worker record was not deleted.', 503);
    return { ...ack, persisted: true, resourceId: data.id };
  }

  if (intent.actionVerb === 'delete' && uri.includes('pages')) {
    const projectId = String(params.projectId || params.id || '');
    const uuidMatch = uri.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
    const key = projectId || (uuidMatch ? uuidMatch[0] : '');
    if (!key) throw new DomainError('validation', 'Pages delete requires a project id.', 400);
    const { data, error } = await admin
      .from('cloud_pages_projects')
      .select('id, user_id, tenant_id')
      .eq('id', key)
      .maybeSingle();
    if (error) throw new DomainError('unavailable', 'The Pages project could not be read for delete.', 503);
    if (!data) return { ...ack, persisted: true, alreadyGone: true };
    const ownerId = String(data.user_id || data.tenant_id || '');
    if (!actorOwnsRow(intent, ownerId)) {
      throw new DomainError('forbidden', 'This Pages delete is not on the actor tenant.', 403);
    }
    const { error: deleteError } = await admin
      .from('cloud_pages_projects')
      .delete()
      .eq('id', data.id)
      .eq('user_id', ownerId);
    if (deleteError) throw new DomainError('unavailable', 'The Pages project was not deleted.', 503);
    const { removePagesAssets } = await import('@/lib/pages/assets');
    await removePagesAssets(String(data.id));
    return { ...ack, persisted: true, resourceId: data.id };
  }

  const { persistCloudResourceDelete } = await import('@/lib/cloud/persistDeletes');
  return persistCloudResourceDelete(intent);
}

async function persistGitAutomationIntent(intent: ActionIntent) {
  const { persistGitAutomation } = await import('@/lib/cloud/persistGitAutomation');
  return persistGitAutomation(intent);
}

async function persistApprovedDelete(intent: ActionIntent) {
  const ack = await routePersists(intent);
  if (!canPersistComputeDeletes()) return ack;
  const { persistCloudResourceDelete } = await import('@/lib/cloud/persistDeletes');
  return persistCloudResourceDelete(intent);
}

registerIntentHandler('network', 'create', routePersists);
registerIntentHandler('network', 'update', routePersists);
registerIntentHandler('network', 'delete', persistApprovedDelete);
registerIntentHandler('network', 'create_tunnel', routePersists);
registerIntentHandler('network', 'rotate_token', routePersists);
registerIntentHandler('network', 'delete_tunnel', async (intent) => {
  const tunnelId = String((intent.parameters as { tunnelId?: string } | undefined)?.tunnelId || '');
  if (!tunnelId) return routePersists(intent);
  if (!canPersistComputeDeletes()) return routePersists(intent);
  const { persistTunnelRevoke } = await import('@/lib/tunnel/archive');
  const result = await persistTunnelRevoke(tunnelId, intent.actor.id);
  if (!result.persisted) {
    throw new DomainError('unavailable', 'The tunnel revoke did not complete.', 502);
  }
  return { ...result, executeInRoute: true };
});
registerIntentHandler('compute', 'create', routePersists);
registerIntentHandler('compute', 'update', routePersists);
registerIntentHandler('compute', 'deploy', routePersists);
registerIntentHandler('compute', 'delete', persistComputeDelete);
registerIntentHandler('compute', 'create_worker', routePersists);
registerIntentHandler('compute', 'update_worker', routePersists);
registerIntentHandler('compute', 'deploy_worker', routePersists);
registerIntentHandler('compute', 'suspend_worker', routePersists);
registerIntentHandler('compute', 'resume_worker', routePersists);
registerIntentHandler('compute', 'delete_worker', persistComputeDelete);
registerIntentHandler('dns', 'create_zone', routePersists);
registerIntentHandler('dns', 'create_record', routePersists);
registerIntentHandler('dns', 'update_record', routePersists);
registerIntentHandler('dns', 'remove_record', routePersists);
registerIntentHandler('dns', 'archive_zone', async (intent) => {
  const zoneId = String((intent.parameters as { zoneId?: string } | undefined)?.zoneId || '');
  if (!zoneId) return routePersists(intent);
  const { persistDnsArchive } = await import('@/lib/dns/archive');
  const result = await persistDnsArchive(zoneId, intent.actor.id);
  if (!result.persisted) {
    throw new DomainError('unavailable', 'The DNS zone archive did not complete.', 502);
  }
  return { ...result, executeInRoute: true };
});
registerIntentHandler('dns', 'rectify_zone', routePersists);
registerIntentHandler('dns', 'toggle_dnssec', routePersists);
registerIntentHandler('dns', 'enable_dnssec', routePersists);
registerIntentHandler('dns', 'disable_dnssec', routePersists);
registerIntentHandler('dns', 'purge_cache', routePersists);
registerIntentHandler('dns', 'add_record', async () => {
  throw new DomainError('validation', 'DNS writes stay on /api/cloud/dns or /api/v1/dns.', 501);
});
registerIntentHandler('dns', 'delete_record', async () => {
  throw new DomainError('validation', 'DNS writes stay on /api/cloud/dns or /api/v1/dns.', 501);
});
registerIntentHandler('dns', 'purge_zone', async () => {
  throw new DomainError('forbidden', 'DNS zone archive stays on /api/cloud/dns after staff approval.', 403);
});
registerIntentHandler('storage', 'create', routePersists);
registerIntentHandler('storage', 'create_bucket', routePersists);
registerIntentHandler('storage', 'create_repository', persistGitAutomationIntent);
registerIntentHandler('storage', 'create_organization', persistGitAutomationIntent);
registerIntentHandler('storage', 'update', routePersists);
registerIntentHandler('storage', 'insert', routePersists);
registerIntentHandler('storage', 'delete', persistApprovedDelete);
registerIntentHandler('storage', 'delete_bucket', persistApprovedDelete);
registerIntentHandler('compute', 'create_workflow', persistGitAutomationIntent);
registerIntentHandler('compute', 'activate', persistGitAutomationIntent);
registerIntentHandler('compute', 'deactivate', persistGitAutomationIntent);
registerIntentHandler('database', 'create', routePersists);
registerIntentHandler('database', 'update', routePersists);
registerIntentHandler('database', 'delete', persistApprovedDelete);
registerIntentHandler('database', 'delete_database', persistApprovedDelete);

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
  const { getAgentRunHandler } = await import('@/lib/modules/intelligence/agentRunSlot');
  const handler = getAgentRunHandler();
  if (!handler) {
    throw new DomainError('handler_unregistered', 'agent_run handler is not registered', 501);
  }
  return handler(intent);
});

async function ensureMcpReadHandlers(): Promise<void> {
  const { registerMcpReadHandlers } = await import('@/lib/ai/agents/mcp-read-handlers');
  registerMcpReadHandlers(registerIntentHandler);
}

async function ensureAssistantWriteHandlers(): Promise<void> {
  const { registerAssistantWriteHandlers } = await import('@/lib/ai/assistant/ag-write-handlers');
  registerAssistantWriteHandlers(registerIntentHandler);
}

export async function dispatchRegisteredHandler(intent: ActionIntent): Promise<unknown> {
  await ensureMcpReadHandlers();
  await ensureAssistantWriteHandlers();
  registerIntentHandler('storage', 'create', routePersists);
  registerIntentHandler('storage', 'create_bucket', routePersists);
  registerIntentHandler('storage', 'update', routePersists);
  registerIntentHandler('storage', 'insert', routePersists);
  registerIntentHandler('storage', 'delete', persistApprovedDelete);
  registerIntentHandler('storage', 'delete_bucket', persistApprovedDelete);
  registerIntentHandler('storage', 'create_repository', persistGitAutomationIntent);
  registerIntentHandler('storage', 'create_organization', persistGitAutomationIntent);
  registerIntentHandler('compute', 'create_workflow', persistGitAutomationIntent);
  registerIntentHandler('compute', 'activate', persistGitAutomationIntent);
  registerIntentHandler('compute', 'deactivate', persistGitAutomationIntent);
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
