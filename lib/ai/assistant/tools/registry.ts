import type { AssistantPersona, AssistantTool, AssistantToolContext, AssistantToolResult } from '../types';
import { marketingTools } from './marketing';
import { portalTools } from './portal';
import { adminTools } from './admin';
import { knowledgeTools } from './knowledge';

const ALL_TOOLS: AssistantTool[] = [
  ...marketingTools,
  ...portalTools,
  ...adminTools,
  ...knowledgeTools,
];

export function toolsForPersona(persona: AssistantPersona): AssistantTool[] {
  return ALL_TOOLS.filter((t) => t.personas.includes(persona));
}

export function toolDefinitionsForPersona(persona: AssistantPersona) {
  return toolsForPersona(persona).map((t) => t.definition);
}

export async function executeAssistantTool(
  name: string,
  rawArgs: string,
  ctx: AssistantToolContext
): Promise<AssistantToolResult> {
  const tool = ALL_TOOLS.find((t) => t.definition.function.name === name);
  if (!tool) return { ok: false, error: `Unknown tool: ${name}` };
  if (!tool.personas.includes(ctx.persona)) {
    return { ok: false, error: `Tool ${name} is not available for persona ${ctx.persona}` };
  }
  if (tool.requiresAuth && !ctx.userId) {
    return { ok: false, error: 'Authentication required for this tool.' };
  }
  if (tool.requiresAdmin && !ctx.isAdmin) {
    return { ok: false, error: 'Admin privilege required for this tool.' };
  }

  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
  } catch {
    return { ok: false, error: 'Tool arguments were not valid JSON.' };
  }

  try {
    return await tool.execute(args, ctx);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Tool failed';
    console.warn('[assistant.tool]', name, msg);
    return { ok: false, error: 'Tool execution failed.' };
  }
}
