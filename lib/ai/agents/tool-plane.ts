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
import { filterToolsForAutonomy, getAutonomyPolicy, type AutonomyPolicy } from './autonomy';

export type UnifiedToolPlane = {
  definitions: AssistantToolDefinition[];
  execute: (call: AssistantToolCall) => Promise<AssistantToolResult>;
  autonomy: AutonomyPolicy;
};

/**
 * Modular tool plane: persona assistant tools + MCP/Action-Gateway tools.
 * Autonomy policy gates tools; MCP mutations surface approval status.
 */
export function buildToolPlane(input: {
  persona: AssistantPersona;
  preferredTools: string[];
  ctx: AssistantToolContext;
  enableMcp: boolean;
  autonomy?: AutonomyPolicy;
}): UnifiedToolPlane {
  const autonomy = input.autonomy || getAutonomyPolicy();
  const assistantDefs = toolDefinitionsForPersona(input.persona);
  const preferred = filterToolsForAutonomy(
    input.preferredTools.length > 0
      ? input.preferredTools
      : assistantDefs.map((t) => t.function.name),
    autonomy
  );

  let definitions =
    preferred.length > 0
      ? assistantDefs.filter((t) => preferred.includes(t.function.name))
      : autonomy.allowsReadTools
        ? [...assistantDefs]
        : assistantDefs.filter((t) =>
            ['search_knowledge', 'get_contact'].includes(t.function.name)
          );

  const knowledge = assistantDefs.find((t) => t.function.name === 'search_knowledge');
  if (knowledge && !definitions.some((t) => t.function.name === 'search_knowledge')) {
    definitions.push(knowledge);
  }

  const mcpNames = new Set<string>();
  // MCP schemas are large — autonomy + admin gate.
  const wantsMcp =
    input.enableMcp &&
    Boolean(input.ctx.userId) &&
    (autonomy.allowsMcp || (input.persona === 'admin' && autonomy.allowsReadTools)) &&
    (input.persona === 'admin' ||
      autonomy.mode === 'propose' ||
      autonomy.mode === 'execute_gated' ||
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
    autonomy,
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
