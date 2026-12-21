import {
  handleMcpToolCall,
  listMcpTools,
  type McpCallContext,
  type McpToolDefinition,
} from '@/lib/mcp/server';
import type { AssistantToolDefinition, AssistantToolResult } from '@/lib/ai/assistant/types';

/** MCP tools safe for in-chat agent loops (read / low-risk). Mutations stay AG-gated via MCP HTTP. */
const AGENT_LOOP_MCP_ALLOW = new Set([
  'vaulthost_billing_query',
  'vaulthost_connectors_list',
  'vaulthost_sop_runbook',
  'vaulthost_kv_operate',
  'vaulthost_dns_manage',
]);

/** Never re-enter the agent mesh from inside a tool loop. */
const AGENT_LOOP_MCP_DENY = new Set(['vaulthost_agent_run', 'vaulthost_ai_chat']);

export function mcpToolsForAgentLoop(opts?: { includeTier2?: boolean }): McpToolDefinition[] {
  return listMcpTools().filter((t) => {
    if (AGENT_LOOP_MCP_DENY.has(t.name)) return false;
    if (t.riskTier >= 2 && !opts?.includeTier2) return false;
    if (t.riskTier >= 3) return false;
    return AGENT_LOOP_MCP_ALLOW.has(t.name) || t.riskTier === 0;
  });
}

export function mcpToOpenAiTools(tools: McpToolDefinition[]): AssistantToolDefinition[] {
  return tools.map((t) => {
    const properties: Record<string, unknown> = {};
    for (const [key, param] of Object.entries(t.inputSchema.properties || {})) {
      properties[key] = {
        type: param.type === 'number' ? 'number' : param.type === 'boolean' ? 'boolean' : 'string',
        description: param.description,
        ...(param.enum ? { enum: param.enum } : {}),
      };
    }
    return {
      type: 'function' as const,
      function: {
        name: t.name,
        description: `[MCP/AG tier-${t.riskTier}] ${t.description}`,
        parameters: {
          type: 'object',
          properties,
          required: t.inputSchema.required || [],
          additionalProperties: false,
        },
      },
    };
  });
}

export async function executeMcpToolForAgent(
  name: string,
  rawArgs: string,
  context: McpCallContext
): Promise<AssistantToolResult> {
  if (AGENT_LOOP_MCP_DENY.has(name)) {
    return { ok: false, error: 'This MCP tool cannot be nested inside an agent tool loop.' };
  }

  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
  } catch {
    return { ok: false, error: 'MCP tool arguments were not valid JSON.' };
  }

  try {
    const { result, error } = await handleMcpToolCall(name, args, context);
    if (error) return { ok: false, error };
    const status = result?.status || 'unknown';
    const executed = status === 'executed';
    const needsHuman =
      status === 'enqueued_for_approval' ||
      status === 'require_confirmation' ||
      status === 'require_step_up_auth';
    return {
      ok: executed || needsHuman,
      data: {
        status,
        requiresApproval: needsHuman,
        result: result
          ? {
              status: result.status,
              intentId: result.intentId,
              riskTier: result.riskTier,
              message: (result as { message?: string }).message,
            }
          : null,
      },
      error: status === 'rejected' ? 'Action Gateway rejected this MCP tool call.' : undefined,
    };
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : 'MCP tool failed' };
  }
}
