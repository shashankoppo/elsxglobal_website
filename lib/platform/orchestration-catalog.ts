/**
 * @module lib/platform/orchestration-catalog
 *
 * Single orchestration catalog — keeps HTTP API paths, MCP tools, and
 * Action Gateway services synchronized for agents and operators.
 *
 * API-first contract: `/api/platform/catalog` exposes this structure.
 * MCP tools are sourced from `lib/mcp/server.ts` (never duplicated here).
 */

import { VAULTHOST_MCP_TOOLS, type McpToolDefinition } from '@/lib/mcp/server';
import { getOrchestrationPlaneSummary } from '@/lib/orchestration';

export interface ApiCapability {
  path: string;
  methods: Array<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'>;
  service: string;
  description: string;
  mcpTool?: string;
}

/** Canonical HTTP surface mapped 1:1 to cloud + gateway + platform routes. */
export const API_CAPABILITIES: readonly ApiCapability[] = [
  {
    path: '/api/health',
    methods: ['GET', 'HEAD'],
    service: 'platform',
    description: 'Process health, auth/DB reachability (no internal URLs leaked)',
  },
  {
    path: '/api/status',
    methods: ['GET'],
    service: 'platform',
    description: 'Public live component status probes for status page',
  },
  {
    path: '/api/openapi',
    methods: ['GET'],
    service: 'platform',
    description: 'OpenAPI 3.1 machine-readable contract',
  },
  {
    path: '/api/platform/catalog',
    methods: ['GET'],
    service: 'platform',
    description: 'Orchestration catalog: MCP tools + API capabilities + sync status',
  },
  {
    path: '/api/platform/meter',
    methods: ['POST'],
    service: 'billing',
    description: 'Usage meter writer (workers/storage/tunnels → usage_records)',
  },
  {
    path: '/api/action-gateway/mcp',
    methods: ['POST'],
    service: 'action_gateway',
    description: 'MCP JSON-RPC 2.0 (initialize, tools/list, tools/call, ping)',
  },
  {
    path: '/api/action-gateway/intent',
    methods: ['POST'],
    service: 'action_gateway',
    description: 'Canonical ActionIntent execution plane',
  },
  {
    path: '/api/action-gateway/approvals',
    methods: ['GET', 'POST'],
    service: 'action_gateway',
    description: 'Dual-control staff approval queue (admin)',
  },
  {
    path: '/api/action-gateway/audit',
    methods: ['GET'],
    service: 'action_gateway',
    description: 'Tamper-evident action audit ledger',
  },
  {
    path: '/api/cloud/dns',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    service: 'dns',
    description: 'VaultDNS zone and record management',
    mcpTool: 'vaulthost_dns_manage',
  },
  {
    path: '/api/cloud/workers',
    methods: ['GET', 'POST'],
    service: 'compute',
    description: 'Edge Workers deploy and lifecycle',
    mcpTool: 'vaulthost_workers_deploy',
  },
  {
    path: '/api/cloud/storage',
    methods: ['GET', 'POST'],
    service: 'storage',
    description: 'VaultR2 S3-compatible object storage',
    mcpTool: 'vaulthost_storage_manage',
  },
  {
    path: '/api/cloud/managed-db',
    methods: ['GET', 'POST'],
    service: 'database',
    description: 'Managed / edge database operations',
    mcpTool: 'vaulthost_sql_query',
  },
  {
    path: '/api/cloud/tunnel',
    methods: ['GET', 'POST'],
    service: 'network',
    description: 'VaultTunnel secure ingress',
    mcpTool: 'vaulthost_tunnel_manage',
  },
  {
    path: '/api/cloud/vps',
    methods: ['GET', 'POST'],
    service: 'compute',
    description: 'VPS lifecycle via provisioning adapters',
    mcpTool: 'vaulthost_vps_manage',
  },
  {
    path: '/api/cloud/ai-gateway',
    methods: ['GET', 'POST'],
    service: 'ai_gateway',
    description: 'Multi-model AI gateway',
    mcpTool: 'vaulthost_ai_chat',
  },
  {
    path: '/api/v1/agents',
    methods: ['GET', 'POST'],
    service: 'ai_gateway',
    description: 'Modular multi-agent mesh (API-key) — catalog + run',
    mcpTool: 'vaulthost_agent_run',
  },
  {
    path: '/api/v1/ai/chat/completions',
    methods: ['POST'],
    service: 'ai_gateway',
    description: 'OpenAI-compatible completions (+ optional agent mesh via x-vaulthost-agent: mesh)',
  },
  {
    path: '/api/assistant/chat',
    methods: ['GET', 'POST'],
    service: 'ai_gateway',
    description: 'Session cookie assistant chat (personas + specialists)',
  },
  {
    path: '/api/assistant/chat/stream',
    methods: ['POST'],
    service: 'ai_gateway',
    description: 'SSE agent telemetry stream (route/plan/tools/done)',
  },

  {
    path: '/api/cloud/containers',
    methods: ['GET', 'POST'],
    service: 'compute',
    description: 'Container namespace inventory with honest orchestrator status',
    mcpTool: 'vaulthost_container_manage',
  },
  {
    path: '/api/cloud/pages',
    methods: ['GET', 'POST'],
    service: 'compute',
    description: 'VaultPages git-based deploys',
    mcpTool: 'vaulthost_pages_deploy',
  },
  {
    path: '/api/cloud/kv',
    methods: ['GET', 'POST'],
    service: 'storage',
    description: 'VaultKV distributed key-value store',
    mcpTool: 'vaulthost_kv_operate',
  },
  {
    path: '/api/reseller/console',
    methods: ['GET', 'POST'],
    service: 'reseller',
    description: 'Reseller console (catalog, customers, orders)',
    mcpTool: 'vaulthost_reseller_console',
  },
  {
    path: '/api/platform/connectors',
    methods: ['GET'],
    service: 'connectors',
    description: 'Connector registry health and capabilities',
    mcpTool: 'vaulthost_connectors_list',
  },
  {
    path: '/api/platform/sops',
    methods: ['GET', 'POST'],
    service: 'sops',
    description: 'SOPs / runbooks catalog',
    mcpTool: 'vaulthost_sop_runbook',
  },
  {
    path: '/api/checkout/create',
    methods: ['POST'],
    service: 'billing',
    description: 'Create hosting order + Razorpay checkout session',
  },
  {
    path: '/api/razorpay/verify',
    methods: ['POST'],
    service: 'billing',
    description: 'Browser payment verify → atomic fulfillment',
  },
  {
    path: '/api/webhooks/razorpay',
    methods: ['POST'],
    service: 'billing',
    description: 'Razorpay server webhook → atomic fulfillment',
  },
] as const;

export interface OrchestrationCatalog {
  version: string;
  generatedAt: string;
  apiFirst: true;
  plane: ReturnType<typeof getOrchestrationPlaneSummary>;
  mcp: {
    endpoint: string;
    protocol: 'json-rpc-2.0';
    methods: string[];
    toolCount: number;
    tools: McpToolDefinition[];
  };
  capabilities: readonly ApiCapability[];
  sync: {
    mcpToolsWithHttpMapping: number;
    mcpToolsMissingHttpMapping: string[];
    httpCapabilitiesWithMcp: number;
    ok: boolean;
  };
}

/** Build the live orchestration catalog and validate MCP↔HTTP sync. */
export function buildOrchestrationCatalog(): OrchestrationCatalog {
  const tools = VAULTHOST_MCP_TOOLS;
  const mappedToolNames = new Set(
    API_CAPABILITIES.map((c) => c.mcpTool).filter((n): n is string => Boolean(n))
  );
  const missing = tools.filter((t) => !mappedToolNames.has(t.name)).map((t) => t.name);
  // billing + domain tools may intentionally lack a single /api/cloud/* twin
  const allowedUnmapped = new Set(['vaulthost_billing_query', 'vaulthost_domain_manage']);
  const unexpectedMissing = missing.filter((n) => !allowedUnmapped.has(n));

  return {
    version: '2026.12.8',
    generatedAt: new Date().toISOString(),
    apiFirst: true,
    plane: getOrchestrationPlaneSummary(),
    mcp: {
      endpoint: '/api/action-gateway/mcp',
      protocol: 'json-rpc-2.0',
      methods: ['initialize', 'ping', 'tools/list', 'tools/call'],
      toolCount: tools.length,
      tools,
    },
    capabilities: API_CAPABILITIES,
    sync: {
      mcpToolsWithHttpMapping: tools.length - missing.length,
      mcpToolsMissingHttpMapping: missing,
      httpCapabilitiesWithMcp: API_CAPABILITIES.filter((c) => c.mcpTool).length,
      ok: unexpectedMissing.length === 0,
    },
  };
}
