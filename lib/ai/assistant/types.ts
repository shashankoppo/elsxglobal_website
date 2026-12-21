/**
 * Modular assistant plane — personas, tools, and chat turns.
 * Inference goes through LiteLLM; tools are server-side and audited by persona.
 */

export type AssistantPersona = 'marketing' | 'portal' | 'admin';

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export type AssistantChatMessage = {
  role: ChatRole;
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: AssistantToolCall[];
};

export type AssistantToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type AssistantToolDefinition = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type AssistantToolContext = {
  persona: AssistantPersona;
  userId: string | null;
  email: string | null;
  isAdmin: boolean;
  /** Service-role client for privileged reads; never return this to the browser. */
  supabaseAdmin: unknown;
  /** User-scoped client when authenticated (RLS). */
  supabaseUser: unknown | null;
  requestId: string;
};

export type AssistantToolResult = {
  ok: boolean;
  /** Safe JSON-serializable payload for the model (no secrets/stack traces). */
  data?: unknown;
  error?: string;
};

export type AssistantToolHandler = (
  args: Record<string, unknown>,
  ctx: AssistantToolContext
) => Promise<AssistantToolResult>;

export type AssistantTool = {
  definition: AssistantToolDefinition;
  /** Which personas may invoke this tool. */
  personas: AssistantPersona[];
  /** Requires a signed-in user. */
  requiresAuth?: boolean;
  /** Requires admin app_metadata.role === admin. */
  requiresAdmin?: boolean;
  execute: AssistantToolHandler;
};

export type AssistantTurnResult = {
  reply: string;
  messages: AssistantChatMessage[];
  toolsUsed: string[];
  model: string | null;
  providerLive: boolean;
  persona: AssistantPersona;
  requestId: string;
};
