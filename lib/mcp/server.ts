import { ActionIntent, RiskTier, TargetService, ActionExecutionResult } from '@/lib/action-gateway/types';
// Dynamic import of processActionIntent breaks static cycle:
// tool-plane → mcp-bridge → mcp/server → gateway → handlerRegistry → runtime → tool-plane

export interface McpToolParameter {
  type: string;
  description: string;
  required?: boolean;
  enum?: string[];
  default?: unknown;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  riskTier: RiskTier;
  targetService: TargetService;
  inputSchema: {
    type: 'object';
    properties: Record<string, McpToolParameter>;
    required: string[];
  };
}

/**
 * Standard MCP Server registry exposing VaultHost cloud capabilities.
 * Every tool invocation routes through the Action Gateway execution plane.
 */
export const VAULTHOST_MCP_TOOLS: McpToolDefinition[] = [
  // 1. vaulthost_dns_manage
  {
    name: 'vaulthost_dns_manage',
    description: 'Read VaultDNS records for the caller tenant. Writes stay on /api/cloud/dns and /api/v1/dns.',
    riskTier: 0,
    targetService: 'dns',
    inputSchema: {
      type: 'object',
      properties: {
        zoneId: { type: 'string', description: 'The target DNS zone ID (e.g., example.com)' },
        action: { 
          type: 'string', 
          enum: ['get_records'], 
          description: 'The DNS operation verb' 
        },
        recordType: { type: 'string', enum: ['A', 'AAAA', 'CNAME', 'TXT', 'MX'], description: 'DNS record type' },
        name: { type: 'string', description: 'Record hostname / subdomain' },
        value: { type: 'string', description: 'Target IP, CNAME hostname, or TXT value' },
        ttl: { type: 'number', description: 'Time-to-live in seconds', default: 300 },
      },
      required: ['zoneId', 'action'],
    },
  },
  // 2. vaulthost_workers_deploy
  {
    name: 'vaulthost_workers_deploy',
    description: 'Deploy or manage workers on a paid VaultHost plan. A global PoP count is not verified.',
    riskTier: 2,
    targetService: 'compute',
    inputSchema: {
      type: 'object',
      properties: {
        workerName: { type: 'string', description: 'Unique identifier for the edge worker' },
        scriptCode: { type: 'string', description: 'JavaScript/TypeScript/WASM code bundle' },
        environment: { type: 'string', enum: ['preview', 'staging', 'production'], description: 'Target environment' },
        action: { type: 'string', enum: ['deploy', 'rollback', 'delete', 'get_status'], description: 'Compute action' },
        routes: { type: 'string', description: 'Comma-separated routing patterns (e.g. api.example.com/*)' },
      },
      required: ['workerName', 'action'],
    },
  },
  // 3. vaulthost_storage_manage
  {
    name: 'vaulthost_storage_manage',
    description: 'Manage S3-compatible VaultR2 zero-egress buckets, assets, and lifecycle rules.',
    riskTier: 1,
    targetService: 'storage',
    inputSchema: {
      type: 'object',
      properties: {
        bucketName: { type: 'string', description: 'Name of the storage bucket' },
        action: { type: 'string', enum: ['list_objects', 'upload_object', 'delete_object', 'delete_bucket'], description: 'Storage verb' },
        objectKey: { type: 'string', description: 'Key/path of the object' },
        contentType: { type: 'string', description: 'MIME type' },
      },
      required: ['bucketName', 'action'],
    },
  },
  // 4. vaulthost_sql_query
  {
    name: 'vaulthost_sql_query',
    description: 'Execute SQL queries or schema migrations on serverless edge SQLite database (VaultD1).',
    riskTier: 1,
    targetService: 'database',
    inputSchema: {
      type: 'object',
      properties: {
        databaseId: { type: 'string', description: 'Database identifier' },
        sqlStatement: { type: 'string', description: 'SQL query or DDL statement to execute' },
        params: { type: 'string', description: 'JSON-serialized array of parameterized query values' },
      },
      required: ['databaseId', 'sqlStatement'],
    },
  },
  // 5. vaulthost_tunnel_manage
  {
    name: 'vaulthost_tunnel_manage',
    description: 'Create, list, and delete VaultTunnel secure ingress tunnels. Returns frpc config for client setup.',
    riskTier: 2,
    targetService: 'network',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'list', 'delete', 'get_status'],
          description: 'Tunnel action',
        },
        tunnelName: { type: 'string', description: 'Unique name of the ingress tunnel' },
        protocol: { type: 'string', enum: ['http', 'https', 'tcp'], description: 'Ingress protocol' },
        subdomain: { type: 'string', description: 'Desired custom subdomain' },
      },
      required: ['action'],
    },
  },
  // 6. vaulthost_vps_manage
  {
    name: 'vaulthost_vps_manage',
    description: 'Create, power on/off, restart, snapshot, and terminate Proxmox VPS instances.',
    riskTier: 2,
    targetService: 'compute',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'start', 'stop', 'restart', 'snapshot', 'terminate', 'list'],
          description: 'Compute lifecycle action',
        },
        serverId: { type: 'string', description: 'Instance or server identifier' },
        plan: {
          type: 'string',
          enum: ['nano', 'standard', 'pro', 'elite'],
          description: 'Hardware tier plan',
        },
        os: {
          type: 'string',
          enum: ['ubuntu-22.04', 'debian-12', 'rocky-9', 'almalinux-9'],
          description: 'Operating system template',
        },
      },
      required: ['action'],
    },
  },
  // 7. vaulthost_ai_chat
  {
    name: 'vaulthost_ai_chat',
    description: 'Send chat completion requests through VaultAI Gateway. Automatically uses cached responses to reduce costs.',
    riskTier: 0,
    targetService: 'ai_gateway',
    inputSchema: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          enum: ['gpt-4o', 'claude-3-5-sonnet', 'gemini-2.0-flash', 'llama-3-70b', 'mistral-7b'],
          description: 'Target foundation model',
        },
        messages: {
          type: 'string',
          description: 'Chat messages array JSON string (role and content objects)',
        },
        temperature: {
          type: 'number',
          description: 'Sampling temperature between 0 and 2',
          default: 0.7,
        },
        max_tokens: {
          type: 'number',
          description: 'Maximum tokens to generate in response',
        },
        stream: {
          type: 'boolean',
          description: 'Whether to stream the response chunks',
          default: false,
        },
      },
      required: ['model', 'messages'],
    },
  },
  // 8. vaulthost_container_manage
  {
    name: 'vaulthost_container_manage',
    description: 'Manage K3s Kubernetes namespaces, deployments, and services for containerized workloads.',
    riskTier: 2,
    targetService: 'compute',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create_namespace', 'list_namespaces', 'deploy', 'scale', 'delete'],
          description: 'Container orchestration verb',
        },
        namespace: { type: 'string', description: 'Kubernetes namespace name' },
        image: { type: 'string', description: 'Container image repository and tag' },
        replicas: { type: 'number', description: 'Number of desired pod replicas' },
        port: { type: 'number', description: 'Container workload service port' },
        domain: { type: 'string', description: 'Ingress routing domain' },
      },
      required: ['action'],
    },
  },
  // 9. vaulthost_pages_deploy
  {
    name: 'vaulthost_pages_deploy',
    description: 'Deploy web applications from git repositories to VaultPages edge network with CI/CD.',
    riskTier: 1,
    targetService: 'compute',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'deploy', 'list', 'delete', 'get_logs'],
          description: 'Pages project or deployment action',
        },
        projectId: { type: 'string', description: 'Unique pages project identifier' },
        gitRepo: { type: 'string', description: 'Git repository URL' },
        branch: { type: 'string', description: 'Git branch to build and deploy', default: 'main' },
        buildCommand: { type: 'string', description: 'Build command (e.g. npm run build)' },
        domain: { type: 'string', description: 'Custom production domain' },
      },
      required: ['action'],
    },
  },
  // 10. vaulthost_domain_manage
  {
    name: 'vaulthost_domain_manage',
    description: 'Register, renew, and manage domains. Check availability and set nameservers.',
    riskTier: 2,
    targetService: 'dns',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['check', 'register', 'list', 'set_nameservers', 'renew', 'get_info'],
          description: 'Domain registrar operation',
        },
        domain: { type: 'string', description: 'Domain name to query or manage' },
        years: { type: 'number', description: 'Registration or renewal duration in years', default: 1 },
        tld: { type: 'string', description: 'Top level domain (e.g. com, io, co.in)' },
      },
      required: ['action'],
    },
  },
  // 11. vaulthost_billing_query
  {
    name: 'vaulthost_billing_query',
    description: 'Query invoices, usage stats, current plan, and billing history for a tenant.',
    riskTier: 0,
    targetService: 'billing',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list_invoices', 'get_usage', 'get_plan', 'list_orders'],
          description: 'Billing query verb',
        },
        period: {
          type: 'string',
          enum: ['current_month', 'last_month', 'last_3_months', 'all'],
          description: 'Billing statement period',
          default: 'current_month',
        },
        resourceType: { type: 'string', description: 'Optional resource type to filter usage' },
      },
      required: ['action'],
    },
  },
  // 12. vaulthost_kv_operate
  {
    name: 'vaulthost_kv_operate',
    description: 'Read and write key-value data in VaultKV globally distributed store with optional TTL.',
    riskTier: 0,
    targetService: 'storage',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['get', 'put', 'delete', 'list', 'bulk_put'],
          description: 'KV store operation',
        },
        namespaceId: { type: 'string', description: 'Target KV namespace identifier' },
        key: { type: 'string', description: 'Key name' },
        value: { type: 'string', description: 'String value to store' },
        ttlSeconds: { type: 'number', description: 'Time-to-live in seconds' },
        prefix: { type: 'string', description: 'Key prefix filter for list operation' },
        entries: { type: 'string', description: 'JSON array of { key, value } pairs for bulk_put' },
      },
      required: ['namespaceId', 'action'],
    },
  },
  // 13. vaulthost_reseller_console
  {
    name: 'vaulthost_reseller_console',
    description:
      'Reseller dual-track console: snapshot, invite/link customers, export ledger. Mutations require Idempotency-Key via HTTP; MCP routes through Action Gateway with spend-tier escalation.',
    riskTier: 1,
    targetService: 'reseller',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['snapshot', 'invite', 'link_customer', 'export_ledger', 'list_catalog'],
          description: 'Reseller operation',
        },
        email: { type: 'string', description: 'Customer email for invite or link' },
        amount_paise: {
          type: 'number',
          description: 'Optional order amount for tier escalation when creating spend intents',
        },
      },
      required: ['action'],
    },
  },
  // 14. vaulthost_connectors_list
  {
    name: 'vaulthost_connectors_list',
    description:
      'List Universal Connector Registry entries (Proxmox, Hestia, VaultAnalytics, ISP stubs) with honest STATUS — Mixpanel is excluded (competitor); RHEL stays later until real.',
    riskTier: 0,
    targetService: 'platform',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'get'],
          description: 'list all or get one by id',
          default: 'list',
        },
        connectorId: { type: 'string', description: 'Connector id when action=get' },
        family: {
          type: 'string',
          enum: ['hypervisor', 'panel', 'os_fleet', 'analytics', 'isp', 'observability', 'payment', 'dns', 'storage'],
          description: 'Optional family filter',
        },
      },
      required: ['action'],
    },
  },
  // 15. vaulthost_sop_runbook
  {
    name: 'vaulthost_sop_runbook',
    description:
      'List or fetch platform SOPs/runbooks (steps, human gates, KB links, format templates). Read-only for agents; mutations are staff HTTP only.',
    riskTier: 0,
    targetService: 'platform',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'get'],
          description: 'list SOPs or get by slug',
          default: 'list',
        },
        slug: { type: 'string', description: 'SOP slug when action=get' },
        category: {
          type: 'string',
          enum: ['ops', 'security', 'billing', 'reseller', 'fulfillment', 'incident', 'ai', 'connector', 'compliance'],
          description: 'Optional SOP category filter',
        },
        audience: {
          type: 'string',
          enum: ['staff', 'reseller', 'customer', 'partner', 'public'],
          description: 'Optional audience filter',
        },
      },
      required: ['action'],
    },
  },
  // 16. vaulthost_agent_run — modular multi-agent mesh entry (MCP-first)
  {
    name: 'vaulthost_agent_run',
    description:
      'Run the VaultHost multi-agent mesh (route → plan → KB ground → tools → memory). Nested MCP cloud tools are disabled inside this call to prevent recursion; use other MCP tools directly for mutations.',
    riskTier: 0,
    targetService: 'ai_gateway',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'User or system prompt for the agent mesh' },
        persona: {
          type: 'string',
          enum: ['marketing', 'portal', 'admin'],
          description: 'Assistant persona (admin requires staff actor)',
          default: 'portal',
        },
        model: { type: 'string', description: 'Optional preferred LiteLLM model id' },
        sessionId: { type: 'string', description: 'Optional durable assistant session id' },
      },
      required: ['message'],
    },
  },
];

export interface McpCallContext {
  tenantId: string;
  actorId: string;
  actorType: 'user' | 'ai_agent' | 'system';
  delegationToken?: string;
  clientIp?: string;
  confirmationToken?: string;
  stepUpAuthToken?: string;
  approverStaffId?: string;
  staff2FaToken?: string;
}

/**
 * Handles incoming MCP JSON-RPC tool calls, mapping them into an ActionIntent
 * and processing them via the Action Gateway.
 */
export async function handleMcpToolCall(
  toolName: string,
  parameters: Record<string, unknown>,
  context: McpCallContext
): Promise<{ result?: ActionExecutionResult; error?: string }> {
  const tool = VAULTHOST_MCP_TOOLS.find((t) => t.name === toolName);
  if (!tool) {
    return { error: `Tool '${toolName}' not found on VaultHost MCP Server` };
  }

  // Derive action verb
  let actionVerb = String(parameters.action || 'query');
  if (toolName === 'vaulthost_ai_chat') {
    actionVerb = 'chat';
  } else if (toolName === 'vaulthost_agent_run') {
    actionVerb = 'agent_run';
  } else if (toolName === 'vaulthost_sql_query') {
    const sql = String(parameters.sqlStatement || '').trim().toLowerCase();
    if (sql.startsWith('select') || sql.startsWith('explain') || sql.startsWith('pragma')) {
      actionVerb = 'read';
    } else if (sql.startsWith('drop') || sql.startsWith('delete') || sql.startsWith('truncate')) {
      actionVerb = 'drop_table';
    } else if (sql.startsWith('update') || sql.startsWith('alter')) {
      actionVerb = 'update';
    } else {
      actionVerb = 'insert';
    }
  }

  // Construct canonical resource identifier across all services
  const resourceTarget = 
    parameters.zoneId || 
    parameters.workerName || 
    parameters.bucketName || 
    parameters.databaseId || 
    parameters.tunnelName || 
    parameters.serverId || 
    parameters.namespace || 
    parameters.projectId || 
    parameters.domain || 
    parameters.namespaceId || 
    parameters.model || 
    'root';

  const intentId = crypto.randomUUID();
  const idempotencyKey = `mcp_${context.tenantId}_${intentId}`;
  const resourceUri = `vaulthost://tenants/${context.tenantId}/services/${tool.targetService}/${resourceTarget}`;

  const intent: ActionIntent = {
    intentId,
    actor: {
      id: context.actorId,
      type: context.actorType,
      tenantId: context.tenantId,
      roles: context.actorType === 'user' ? ['developer'] : ['ai_agent'],
      delegationToken: context.delegationToken,
      clientIp: context.clientIp,
    },
    targetService: tool.targetService,
    actionVerb,
    resourceUri,
    parameters,
    idempotencyKey,
    reasoningTrace: `Invoked via MCP Server Tool [${toolName}]`,
    createdAt: new Date().toISOString(),
  };

  // Route directly to Action Gateway execution plane with enforced risk tier from tool definition
  const { processActionIntent } = await import('@/lib/action-gateway/gateway');
  const executionResult = await processActionIntent(intent, {
    confirmationToken: context.confirmationToken,
    stepUpAuthToken: context.stepUpAuthToken,
    approverStaffId: context.approverStaffId,
    staff2FaToken: context.staff2FaToken,
    tenantPolicyOverrides: [
      {
        tenantId: context.tenantId,
        enforceTier: tool.riskTier,
      },
    ],
  });

  const output = (executionResult.executionOutput || {}) as { executeInRoute?: boolean; persisted?: boolean };
  if (
    executionResult.status === 'executed' &&
    output.executeInRoute &&
    output.persisted !== true &&
    !/^(get|list|describe|read|query|get_records|get_status)$/i.test(actionVerb)
  ) {
    return {
      error: 'This mutation persists on the product HTTP desk. The gateway recorded the intent and did not write the resource.',
      result: { ...executionResult, status: 'rejected', message: 'Desk HTTP route required to persist this mutation.' },
    };
  }

  return { result: executionResult };
}

/**
 * Returns the list of registered MCP tools for discovery by reasoning engines.
 */
export function listMcpTools(): McpToolDefinition[] {
  return VAULTHOST_MCP_TOOLS;
}
