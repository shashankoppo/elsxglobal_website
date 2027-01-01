import { CONTACT } from '@/lib/contact';
import { DOMAIN_API_BASE, DOMAIN_API_ENDPOINTS } from '@/lib/domains/apiCatalog';

function domainApiPaths() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of DOMAIN_API_ENDPOINTS) {
    const path = `${DOMAIN_API_BASE}${e.path ? `/${e.path}` : ''}`;
    const params = Array.from(e.path.matchAll(/\{(\w+)\}/g)).map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    (paths[path] ||= {})[e.method.toLowerCase()] = {
      summary: e.summary,
      description: `Requires the domains:${e.scope} scope.`,
      tags: ['Domains'],
      security: [{ ApiKeyAuth: [] }],
      parameters: params,
      ...(e.body ? { requestBody: { content: { 'application/json': { example: e.body } } } } : {}),
      responses: { '200': { description: 'Success' }, '401': { description: 'Invalid API key' }, '403': { description: 'Missing scope' } },
    };
  }
  return paths;
}

/** Canonical OpenAPI 3.1 document. Shared by the HTTP route and download packs. */
export function getOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'VaultHost Cloud Infrastructure & Decoupled Intelligence API',
      version: '2026.09.1',
      description: 'API-First Multi-Modular Protocol for VaultHost Anycast Cloud Platform, S3 Object Storage, Edge Workers, and Action Gateway Execution Plane.',
      contact: {
        name: 'VaultHost Developer Platform',
        url: 'https://elsxglobal.com/docs/api',
        email: CONTACT.email.general,
      },
      license: {
        name: 'Proprietary Enterprise License',
        url: 'https://elsxglobal.com/legal/terms',
      },
    },
    servers: [
      {
        url: 'https://api.elsxglobal.com/v1',
        description: 'VaultHost API gateway for this deployment',
      },
      {
        url: 'https://www.elsxglobal.com/api/v1',
        description: 'First-party portal API on this deployment',
      },
    ],
    paths: {
      '/api/cloud/dns': {
        get: {
          summary: 'List DNS records for a zone',
          tags: ['DNS & Network'],
          parameters: [
            {
              name: 'zone',
              in: 'query',
              required: false,
              schema: { type: 'string', default: 'vaulthost.dev' },
              description: 'Target authoritative domain zone',
            },
          ],
          responses: {
            '200': {
              description: 'Active DNS records returned successfully',
            },
          },
        },
        post: {
          summary: 'Mutate DNS records or purge edge cache',
          tags: ['DNS & Network'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['create_record', 'delete_record', 'purge_cache'] },
                    zone: { type: 'string' },
                    type: { type: 'string', enum: ['A', 'AAAA', 'CNAME', 'TXT', 'MX'] },
                    name: { type: 'string' },
                    content: { type: 'string' },
                    ttl: { type: 'number', default: 300 },
                    proxied: { type: 'boolean', default: true },
                    record_id: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Operation completed and signed by Action Gateway' },
            '400': { description: 'Validation failure' },
          },
        },
      },
      '/api/cloud/workers': {
        get: {
          summary: 'List account worker inventory or stored logs',
          tags: ['Edge Compute'],
          parameters: [
            { name: 'logs', in: 'query', schema: { type: 'boolean' } },
            { name: 'worker', in: 'query', schema: { type: 'string' } },
            { name: 'id', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Account-scoped worker inventory and honest runtime status' },
          },
        },
        post: {
          summary: 'Create, update, suspend, or resume worker inventory',
          tags: ['Edge Compute'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['deploy_worker', 'create_worker', 'update_worker', 'suspend_worker', 'resume_worker', 'delete_worker'] },
                    name: { type: 'string' },
                    script: { type: 'string' },
                    routes: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Inventory saved. Isolate runtime is reported separately and is not a global fleet claim.' },
          },
        },
      },
      '/api/cloud/pages': {
        get: {
          summary: 'List account Pages inventory, project detail, or stored deployments',
          tags: ['Pages'],
          parameters: [
            { name: 'id', in: 'query', schema: { type: 'string' } },
            { name: 'action', in: 'query', schema: { type: 'string', enum: ['logs'] } },
          ],
          responses: {
            '200': { description: 'Account-scoped Pages inventory. Deployments appear only when stored rows exist.' },
          },
        },
        post: {
          summary: 'Create, update, or delete Pages inventory',
          tags: ['Pages'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['create', 'update', 'delete'] },
                    name: { type: 'string' },
                    gitRepo: { type: 'string' },
                    branch: { type: 'string' },
                    domain: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Inventory saved. A builder deploy and preview URL are not claimed.' },
          },
        },
      },
      '/api/cloud/containers': {
        get: {
          summary: 'List account container namespace inventory, namespace detail, or stored workloads',
          tags: ['Containers'],
          parameters: [
            { name: 'id', in: 'query', schema: { type: 'string' } },
            { name: 'action', in: 'query', schema: { type: 'string', enum: ['logs'] } },
          ],
          responses: {
            '200': { description: 'Account-scoped namespace inventory. Replica counts and logs are not published without an orchestrator.' },
          },
        },
        post: {
          summary: 'Create or delete namespace and workload inventory',
          tags: ['Containers'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['create_namespace', 'delete_namespace', 'create_workload', 'delete_workload', 'scale', 'logs'] },
                    displayName: { type: 'string' },
                    namespace: { type: 'string' },
                    name: { type: 'string' },
                    image: { type: 'string' },
                    plan: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Inventory saved. A live cluster, replica count, and log stream are not claimed.' },
          },
        },
      },
      '/api/cloud/cdn': {
        get: {
          summary: 'List account CDN policy inventory or one policy detail',
          tags: ['CDN'],
          parameters: [{ name: 'id', in: 'query', schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Account-scoped policy inventory. Cache hit rates, PoP maps, and a live CDN fleet are not published.' },
          },
        },
        post: {
          summary: 'Create, update, or delete CDN policy inventory',
          tags: ['CDN'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['create', 'update', 'delete', 'purge', 'analytics'] },
                    name: { type: 'string' },
                    domain: { type: 'string' },
                    origin_url: { type: 'string' },
                    cache_ttl_seconds: { type: 'integer' },
                    id: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Policy inventory saved. A live CDN adapter, cache hit rate, and PoP map are not claimed.' },
          },
        },
      },
      '/api/cloud/storage': {
        get: {
          summary: 'List S3-compatible object storage buckets and egress metrics',
          tags: ['Object Storage'],
          responses: {
            '200': { description: 'Buckets with zero-egress cost telemetry' },
          },
        },
        post: {
          summary: 'Create or delete storage bucket',
          tags: ['Object Storage'],
          responses: {
            '200': { description: 'Bucket provisioned across Anycast topology' },
          },
        },
      },
      '/api/cloud/ai-gateway': {
        get: {
          summary: 'AI gateway desk: keys, usage records, and live runtime probe',
          tags: ['VaultAI Gateway'],
          responses: {
            '200': { description: 'Account keys (prefix only), ai_tokens usage, and probe status. LiteLLM may be unconfigured.' },
          },
        },
        post: {
          summary: 'Create/revoke gateway keys or run a session completion when the probe succeeds',
          tags: ['VaultAI Gateway'],
          responses: {
            '200': { description: 'Key mutation (secret shown once on create) or a live completion' },
            '503': { description: 'Gateway unconfigured or probe failed; no simulated answer' },
          },
        },
      },
      '/api/action-gateway/intent': {
        post: {
          summary: 'Dispatch canonical ActionIntent to the Deterministic Execution Plane',
          description: 'Autonomous AI agents must route all mutation requests through this endpoint. Gateway verifies risk tiers (0-3), calculates HMAC-SHA256 signature, and enforces safety bounds.',
          tags: ['Action Gateway & Decoupled Intelligence'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ActionIntent',
                },
              },
            },
          },
          responses: {
            '200': { description: 'Action executed or challenged with TOTP / staff queue' },
          },
        },
      },
      '/api/platform/catalog': {
        get: {
          summary: 'Orchestration catalog (MCP tools + HTTP capabilities + sync status)',
          description: 'Single source for agents and operators. Requires session or x-admin-secret.',
          tags: ['Platform Orchestration'],
          responses: {
            '200': { description: 'Catalog with mcp.tools and capabilities[]' },
            '401': { description: 'Unauthorized' },
            '409': { description: 'MCP↔HTTP sync drift detected' },
          },
        },
      },
      '/api/action-gateway/mcp': {
        post: {
          summary: 'Model Context Protocol (MCP) JSON-RPC 2.0 Server',
          description: 'Verified session or x-admin-secret required. Tenant bound from app_metadata (headers alone are rejected). Methods: initialize, ping, tools/list, tools/call.',
          tags: ['Action Gateway & Decoupled Intelligence'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['jsonrpc', 'method', 'id'],
                  properties: {
                    jsonrpc: { type: 'string', enum: ['2.0'] },
                    id: { type: 'string' },
                    method: { type: 'string', enum: ['initialize', 'ping', 'tools/list', 'tools/call'] },
                    params: { type: 'object' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'JSON-RPC 2.0 response with tool output' },
            '401': { description: 'Missing verified session' },
          },
        },
      },
      '/api/action-gateway/audit': {
        get: {
          summary: 'Query tamper-proof cryptographic audit log ledger',
          tags: ['Action Gateway & Decoupled Intelligence'],
          parameters: [
            { name: 'targetService', in: 'query', schema: { type: 'string' } },
            { name: 'riskTier', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'number', default: 100 } },
          ],
          responses: {
            '200': { description: 'Ledger entries chained with HMAC-SHA256 signatures' },
          },
        },
      },
      '/api/v1/reseller': {
        get: {
          summary: 'Reseller console snapshot (dual-track finance, orders, ledger)',
          tags: ['Reseller'],
          security: [{ ApiKeyAuth: [] }],
          responses: {
            '200': { description: 'Reseller subtree snapshot' },
            '401': { description: 'Invalid reseller API key' },
          },
        },
        post: {
          summary: 'Reseller mutations: invite, link_customer, order_create',
          tags: ['Reseller'],
          security: [{ ApiKeyAuth: [] }],
          parameters: [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: true,
              schema: { type: 'string', minLength: 8 },
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', enum: ['invite', 'link_customer', 'order_create'] },
                    email: { type: 'string', format: 'email' },
                    amount_paise: { type: 'integer' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Mutation acknowledged' },
            '402': { description: 'Insufficient credit / spend cap' },
            '409': { description: 'Idempotency conflict' },
          },
        },
      },
      '/api/reseller/console': {
        get: {
          summary: 'Session reseller console (portal UI)',
          tags: ['Reseller'],
          responses: { '200': { description: 'Full console snapshot including catalog and API keys' } },
        },
        post: {
          summary: 'Portal reseller actions: link, invite, mint_key, revoke_key, record_payout (staff). POST requires Idempotency-Key.',
          tags: ['Reseller'],
          responses: {
            '200': { description: 'Action result' },
            '400': { description: 'Missing Idempotency-Key or validation error' },
            '409': { description: 'Idempotency conflict' },
          },
        },
      },
      '/api/platform/connectors': {
        get: {
          summary: 'Universal Connector Registry catalog (honest STATUS)',
          tags: ['Platform'],
          parameters: [
            { name: 'health', in: 'query', schema: { type: 'string', enum: ['0', '1'] }, description: 'Staff-only health matrix when 1' },
            { name: 'family', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Connector manifests' } },
        },
      },
      '/api/platform/sops': {
        get: {
          summary: 'List or fetch SOPs/runbooks (modular ops knowledge)',
          tags: ['Platform', 'SOPs'],
          parameters: [
            { name: 'slug', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'audience', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'steps', in: 'query', schema: { type: 'string', enum: ['0', '1'] } },
          ],
          responses: { '200': { description: 'SOP list or single SOP with steps/formats' } },
        },
        post: {
          summary: 'Staff: sync_registry or upsert SOP',
          tags: ['Platform', 'SOPs'],
          responses: { '200': { description: 'Sync or upsert result' }, '403': { description: 'Staff only' } },
        },
      },
      '/api/cloud/vps': {
        get: { summary: 'List or describe VPS inventory', tags: ['Compute'], responses: { '200': { description: 'VPS rows' } } },
        post: { summary: 'VPS lifecycle mutations', tags: ['Compute'], responses: { '200': { description: 'Mutation result' } } },
      },
      '/api/cloud/tunnel': {
        get: { summary: 'List tunnels', tags: ['Network'], responses: { '200': { description: 'Tunnel rows' } } },
        post: { summary: 'Tunnel mutations', tags: ['Network'], responses: { '200': { description: 'Mutation result' } } },
      },
      '/api/cloud/kv': {
        get: { summary: 'KV namespaces', tags: ['Data'], responses: { '200': { description: 'KV rows' } } },
        post: { summary: 'KV mutations', tags: ['Data'], responses: { '200': { description: 'Mutation result' } } },
      },
      '/api/cloud/billing': {
        get: { summary: 'Cloud billing summary', tags: ['Billing'], responses: { '200': { description: 'Billing payload' } } },
      },
      ...domainApiPaths(),
      '/api/v1/analytics/sites': {
        get: {
          summary: 'List VaultAnalytics sites (first-party; not Mixpanel)',
          tags: ['VaultAnalytics'],
          responses: { '200': { description: 'Sites for signed-in user or staff' } },
        },
        post: {
          summary: 'Create analytics site; returns write_key once',
          tags: ['VaultAnalytics'],
          responses: { '200': { description: 'Site + write_key' } },
        },
      },
      '/api/v1/analytics/ingest': {
        post: {
          summary: 'Ingest product events with X-VaultAnalytics-Key',
          tags: ['VaultAnalytics'],
          parameters: [
            { name: 'X-VaultAnalytics-Key', in: 'header', required: true, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Ingested count' }, '401': { description: 'Invalid write key' } },
        },
      },
      '/api/v1/analytics/query': {
        get: {
          summary: 'Query site summary (session)',
          tags: ['VaultAnalytics'],
          parameters: [
            { name: 'site_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'since_hours', in: 'query', schema: { type: 'integer', default: 24 } },
          ],
          responses: { '200': { description: 'Event counts and top paths' } },
        },
      },
      '/api/v1/ai/chat/completions': {
        post: {
          summary: 'OpenAI-compatible chat completions (API key)',
          tags: ['VaultAI Gateway'],
          security: [{ ApiKeyAuth: [] }],
          responses: {
            '200': { description: 'Completion payload' },
            '401': { description: 'Invalid API key' },
          },
        },
      },
      '/api/v1/agents': {
        get: {
          summary: 'Agent catalog (API key)',
          tags: ['VaultAI Gateway'],
          security: [{ ApiKeyAuth: [] }],
          responses: {
            '200': { description: 'Specialists, autonomy, and control-plane snapshot' },
            '401': { description: 'Invalid API key' },
          },
        },
        post: {
          summary: 'Run multi-agent mesh (API key)',
          tags: ['VaultAI Gateway'],
          security: [{ ApiKeyAuth: [] }],
          responses: {
            '200': { description: 'Agent turn result' },
            '401': { description: 'Invalid API key' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'Authorization',
        },
        TenantHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-VaultHost-Tenant',
        },
      },
      schemas: {
        ActionIntent: {
          type: 'object',
          required: ['intentId', 'actor', 'targetService', 'actionVerb', 'resourceUri', 'parameters', 'idempotencyKey', 'createdAt'],
          properties: {
            intentId: { type: 'string', format: 'uuid' },
            actor: {
              type: 'object',
              required: ['id', 'type', 'tenantId'],
              properties: {
                id: { type: 'string' },
                type: { type: 'string', enum: ['ai_agent', 'user', 'system'] },
                tenantId: { type: 'string' },
                roles: { type: 'array', items: { type: 'string' } },
              },
            },
            targetService: { type: 'string', enum: ['dns', 'compute', 'storage', 'database', 'ai_gateway', 'iam', 'network', 'billing', 'reseller', 'platform'] },
            actionVerb: { type: 'string' },
            resourceUri: { type: 'string' },
            parameters: { type: 'object' },
            idempotencyKey: { type: 'string' },
            reasoningTrace: { type: 'string' },
            confidenceScore: { type: 'number', minimum: 0, maximum: 1 },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
  };
}
