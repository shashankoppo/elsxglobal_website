import { executeAssistantTool, toolDefinitionsForPersona } from '@/lib/ai/assistant/tools/registry';
import type {
  AssistantPersona,
  AssistantToolCall,
  AssistantToolContext,
  AssistantToolDefinition,
  AssistantToolResult,
} from '@/lib/ai/assistant/types';
import {
  executeMcpToolForAgent,
  mcpToOpenAiTools,
  mcpToolsForAgentLoop,
} from './mcp-bridge';
import type { McpCallContext } from '@/lib/mcp/server';

export type UnifiedToolPlane = {
  definitions: AssistantToolDefinition[];
  execute: (call: AssistantToolCall) => Promise<AssistantToolResult>;
};

/**
 * Modular tool plane: persona assistant tools + MCP/Action-Gateway tools.
 * MCP mutations surface approval status instead of silently mutating.
 */
export function buildToolPlane(input: {
  persona: AssistantPersona;
  preferredTools: string[];
  ctx: AssistantToolContext;
  enableMcp: boolean;
}): UnifiedToolPlane {
  const assistantDefs = toolDefinitionsForPersona(input.persona);
  let definitions =
    input.preferredTools.length > 0
      ? assistantDefs.filter((t) => input.preferredTools.includes(t.function.name))
      : [...assistantDefs];

  const knowledge = assistantDefs.find((t) => t.function.name === 'search_knowledge');
  if (knowledge && !definitions.some((t) => t.function.name === 'search_knowledge')) {
    definitions.push(knowledge);
  }

  const mcpNames = new Set<string>();
  // MCP schemas are large — only attach for admin (or when explicitly requested via preferredTools).
  const wantsMcp =
    input.enableMcp &&
    Boolean(input.ctx.userId) &&
    (input.persona === 'admin' ||
      input.preferredTools.some((n) => n.startsWith('vaulthost_') || n.includes('mcp')));
  if (wantsMcp) {
    const mcpDefs = mcpToOpenAiTools(
      mcpToolsForAgentLoop({ includeTier2: input.persona === 'admin' && input.ctx.isAdmin })
    );
    for (const d of mcpDefs) {
      if (!definitions.some((x) => x.function.name === d.function.name)) {
        definitions.push(d);
        mcpNames.add(d.function.name);
      }
    }
  }

  const mcpContext: McpCallContext | null =
    input.enableMcp && input.ctx.userId
      ? {
          tenantId: input.ctx.userId,
          actorId: input.ctx.userId,
          actorType: 'ai_agent',
        }
      : null;

  return {
    definitions,
    execute: async (call) => {
      if (mcpNames.has(call.function.name) && mcpContext) {
        return executeMcpToolForAgent(call.function.name, call.function.arguments, mcpContext);
      }
      return executeAssistantTool(call.function.name, call.function.arguments, input.ctx);
    },
  };
}

/** Parallel tool execution (Bedrock/Vertex-style concurrent tool calls). */
export async function executeToolsParallel(
  calls: AssistantToolCall[],
  execute: (call: AssistantToolCall) => Promise<AssistantToolResult>,
  onEach?: (phase: 'start' | 'end', name: string, ok?: boolean) => void | Promise<void>
): Promise<Array<{ call: AssistantToolCall; result: AssistantToolResult }>> {
  return Promise.all(
    calls.map(async (call) => {
      await onEach?.('start', call.function.name);
      const result = await execute(call);
      await onEach?.('end', call.function.name, result.ok);
      return { call, result };
    })
  );
}
