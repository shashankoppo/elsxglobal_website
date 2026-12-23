import type { ActionIntent } from '@/lib/action-gateway/types';

export type AgentRunHandler = (intent: ActionIntent) => Promise<unknown>;

let agentRunHandler: AgentRunHandler | null = null;

export function setAgentRunHandler(handler: AgentRunHandler): void {
  agentRunHandler = handler;
}

export function getAgentRunHandler(): AgentRunHandler | null {
  return agentRunHandler;
}
