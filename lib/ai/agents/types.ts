import type { AssistantPersona, AssistantToolContext, AssistantTurnResult } from '@/lib/ai/assistant/types';

/** Specialist agents routed by the supervisor (hyperscaler-style agent mesh). */
export type AgentId =
  | 'supervisor'
  | 'knowledge'
  | 'billing'
  | 'support'
  | 'ops'
  | 'sales'
  | 'general';

export type AgentEvent =
  | { type: 'route'; agentId: AgentId; reason: string }
  | { type: 'plan'; steps: string[] }
  | { type: 'tool_start'; name: string }
  | { type: 'tool_end'; name: string; ok: boolean }
  | { type: 'token'; text: string }
  | { type: 'done'; result: AgentTurnResult }
  | { type: 'error'; message: string };

export type AgentTurnResult = AssistantTurnResult & {
  agentId: AgentId;
  sessionId: string | null;
  plan: string[];
  groundedSources: string[];
};

export type AgentRuntimeInput = {
  persona: AssistantPersona;
  userMessage: string;
  history: Array<{ role: 'user' | 'assistant' | 'tool' | 'system'; content: string | null }>;
  ctx: AssistantToolContext;
  model?: string;
  sessionId?: string | null;
  /** When false, skip MCP/AG tools (anonymous marketing or nested MCP agent_run). */
  enableMcp?: boolean;
  /** Emit progressive events for SSE. */
  onEvent?: (event: AgentEvent) => void | Promise<void>;
};
